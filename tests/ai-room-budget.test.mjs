import test from "node:test";
import assert from "node:assert/strict";
import {
  AGENT_OUTPUT_TOKENS,
  FINAL_OUTPUT_TOKENS,
  ULTRON_OUTPUT_TOKENS,
  canStartAgent,
  canStartFinal,
  consumeAgentCall,
  consumeFinalCall,
  createTaskBudget,
  providerCooldownMs,
  providerTimeoutCapMs
} from "../lib/ai-room-budget.ts";

test("default budget reserves two provider attempts for every stage", () => {
  const budget = createTaskBudget(12, 9000);
  assert.equal(budget.remainingCalls, 12);
  assert.equal(budget.remainingOutputTokens, 9000);
  for (const stage of ["ULTRON", "Planner", "Coder", "Reviewer", "Tester", "FINAL"]) {
    assert.equal(budget.remainingStageCalls[stage], 2, stage);
  }
});

test("Planner and Coder cannot consume Reviewer or Tester retry slots", () => {
  const budget = createTaskBudget(12, 9000);

  for (const stage of ["Planner", "Coder"]) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const check = canStartAgent(budget, stage, AGENT_OUTPUT_TOKENS, 3 * AGENT_OUTPUT_TOKENS + FINAL_OUTPUT_TOKENS);
      assert.equal(check.ok, true, stage);
      consumeAgentCall(budget, stage, AGENT_OUTPUT_TOKENS);
    }
  }

  assert.equal(budget.remainingStageCalls.Reviewer, 2);
  assert.equal(budget.remainingStageCalls.Tester, 2);
  assert.equal(canStartAgent(budget, "Reviewer", AGENT_OUTPUT_TOKENS, AGENT_OUTPUT_TOKENS + FINAL_OUTPUT_TOKENS).ok, true);
  assert.equal(canStartAgent(budget, "Tester", AGENT_OUTPUT_TOKENS, FINAL_OUTPUT_TOKENS).ok, true);
});

test("an 8-call task gives independent retries to Reviewer and Tester first", () => {
  const budget = createTaskBudget(8, 6000);
  assert.deepEqual(budget.remainingStageCalls, {
    ULTRON: 1,
    Planner: 1,
    Coder: 1,
    Reviewer: 2,
    Tester: 2,
    FINAL: 1
  });
});

test("minimum budget guarantees one attempt for all five agents and final synthesis", () => {
  const budget = createTaskBudget(1, 1);
  assert.equal(budget.remainingCalls, 6);
  assert.equal(budget.remainingOutputTokens, 4500);
  for (const stage of ["ULTRON", "Planner", "Coder", "Reviewer", "Tester", "FINAL"]) {
    assert.equal(budget.remainingStageCalls[stage], 1, stage);
  }
});

test("output reservation prevents an early stage from spending final-answer tokens", () => {
  const budget = createTaskBudget(6, 4500);
  const check = canStartAgent(budget, "ULTRON", ULTRON_OUTPUT_TOKENS, 4 * AGENT_OUTPUT_TOKENS + FINAL_OUTPUT_TOKENS);
  assert.equal(check.ok, true);
  consumeAgentCall(budget, "ULTRON", ULTRON_OUTPUT_TOKENS);

  budget.remainingOutputTokens = AGENT_OUTPUT_TOKENS + 100;
  const insufficient = canStartAgent(budget, "Planner", AGENT_OUTPUT_TOKENS, 200);
  assert.equal(insufficient.ok, false);
  assert.match(insufficient.reason, /token bütçesi/i);
});

test("final synthesis retains its own call and output budget", () => {
  const budget = createTaskBudget(6, 4500);
  for (const stage of ["ULTRON", "Planner", "Coder", "Reviewer", "Tester"]) {
    const tokens = stage === "ULTRON" ? ULTRON_OUTPUT_TOKENS : AGENT_OUTPUT_TOKENS;
    const reserve = stage === "ULTRON"
      ? 4 * AGENT_OUTPUT_TOKENS + FINAL_OUTPUT_TOKENS
      : stage === "Planner" || stage === "Coder"
        ? 2 * AGENT_OUTPUT_TOKENS + FINAL_OUTPUT_TOKENS
        : stage === "Reviewer"
          ? AGENT_OUTPUT_TOKENS + FINAL_OUTPUT_TOKENS
          : FINAL_OUTPUT_TOKENS;
    assert.equal(canStartAgent(budget, stage, tokens, reserve).ok, true, stage);
    consumeAgentCall(budget, stage, tokens);
  }
  assert.equal(canStartFinal(budget).ok, true);
  consumeFinalCall(budget, FINAL_OUTPUT_TOKENS);
  assert.equal(budget.remainingStageCalls.FINAL, 0);
  assert.equal(budget.remainingOutputTokens, 0);
});

test("provider cooldown distinguishes 503, 429, slow Gemini and output truncation", () => {
  assert.equal(providerCooldownMs("gemini", 503, "API_ERROR_503", true), 90000);
  assert.equal(providerCooldownMs("gemini", 429, "API_ERROR_429", true), 60000);
  assert.equal(providerCooldownMs("gemini", undefined, "TIMEOUT", true), 45000);
  assert.equal(providerCooldownMs("openrouter", undefined, "OUTPUT_TOKEN_LIMIT", true), 15000);
});

test("provider timeouts are shorter for routine Gemini calls and cooling fallbacks", () => {
  assert.equal(providerTimeoutCapMs("gemini", "medium", false, false), 8500);
  assert.equal(providerTimeoutCapMs("gemini", "high", false, false), 12000);
  assert.equal(providerTimeoutCapMs("gemini", "low", true, false), 12000);
  assert.equal(providerTimeoutCapMs("gemini", "medium", false, true), 3500);
  assert.equal(providerTimeoutCapMs("openrouter", "medium", false, false), 10000);
});
