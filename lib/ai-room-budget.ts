export type BudgetStage = "ULTRON" | "Planner" | "Coder" | "Reviewer" | "Tester" | "FINAL";
export type ReasoningLevel = "low" | "medium" | "high" | "very-high";

export type TaskBudget = {
  remainingCalls: number;
  remainingOutputTokens: number;
  remainingStageCalls: Record<BudgetStage, number>;
};

export type BudgetCheck = { ok: true } | { ok: false; reason: string };

export const MIN_REQUIRED_AGENT_CALLS = 6;
export const ULTRON_OUTPUT_TOKENS = 700;
export const AGENT_OUTPUT_TOKENS = 700;
export const FINAL_OUTPUT_TOKENS = 1000;
export const MIN_REQUIRED_OUTPUT_TOKENS =
  ULTRON_OUTPUT_TOKENS + 4 * AGENT_OUTPUT_TOKENS + FINAL_OUTPUT_TOKENS;

export function createTaskBudget(configuredCalls = 12, configuredTokens = 9000): TaskBudget {
  const safeCalls = Number.isFinite(configuredCalls) && configuredCalls > 0
    ? Math.floor(configuredCalls)
    : 12;
  const safeTokens = Number.isFinite(configuredTokens) && configuredTokens > 0
    ? Math.floor(configuredTokens)
    : 9000;
  const totalCalls = Math.max(MIN_REQUIRED_AGENT_CALLS, Math.min(12, safeCalls));
  const remainingStageCalls: Record<BudgetStage, number> = {
    ULTRON: 1,
    Planner: 1,
    Coder: 1,
    Reviewer: 1,
    Tester: 1,
    FINAL: 1
  };

  let extraCalls = totalCalls - MIN_REQUIRED_AGENT_CALLS;
  const retryOrder: BudgetStage[] = ["Reviewer", "Tester", "ULTRON", "Planner", "Coder", "FINAL"];
  for (const stage of retryOrder) {
    if (extraCalls <= 0) break;
    remainingStageCalls[stage] += 1;
    extraCalls -= 1;
  }

  return {
    remainingCalls: totalCalls,
    remainingOutputTokens: Math.max(
      MIN_REQUIRED_OUTPUT_TOKENS,
      Math.min(12000, safeTokens)
    ),
    remainingStageCalls
  };
}

export function canStartAgent(
  budget: TaskBudget,
  stage: Exclude<BudgetStage, "FINAL">,
  requestedTokens: number,
  reserveOutputTokens: number
): BudgetCheck {
  if (budget.remainingCalls <= 0 || budget.remainingStageCalls[stage] <= 0) {
    return {
      ok: false,
      reason: "Sağlayıcı çağrı bütçesi yetersiz: " + stage +
        " ajanının kendisine ayrılan çağrı hakkı tükendi."
    };
  }
  if (budget.remainingOutputTokens < requestedTokens + reserveOutputTokens) {
    return {
      ok: false,
      reason: "Çıktı token bütçesi yetersiz: " + budget.remainingOutputTokens +
        " token kaldı; bu görev için " + requestedTokens +
        ", sonraki aşamalar için " + reserveOutputTokens + " token ayrılmalı."
    };
  }
  return { ok: true };
}

export function consumeAgentCall(
  budget: TaskBudget,
  stage: Exclude<BudgetStage, "FINAL">,
  outputTokens: number
) {
  budget.remainingCalls -= 1;
  budget.remainingStageCalls[stage] -= 1;
  budget.remainingOutputTokens -= outputTokens;
}

export function canStartFinal(budget: TaskBudget): BudgetCheck {
  if (
    budget.remainingCalls <= 0 ||
    budget.remainingStageCalls.FINAL <= 0 ||
    budget.remainingOutputTokens < 128
  ) {
    return {
      ok: false,
      reason: "Nihai sentez için ayrılan sağlayıcı çağrı veya çıktı token bütçesi tükendi."
    };
  }
  return { ok: true };
}

export function consumeFinalCall(budget: TaskBudget, outputTokens: number) {
  budget.remainingCalls -= 1;
  budget.remainingStageCalls.FINAL -= 1;
  budget.remainingOutputTokens -= outputTokens;
}

export function providerCooldownMs(
  providerId: string,
  status?: number,
  code?: string,
  retryable = false
): number {
  if (status === 401 || status === 403) return 90_000;
  if (status === 429) return 60_000;
  if (status === 503) return 90_000;
  if (providerId === "gemini" && code === "TIMEOUT") return 45_000;
  if (code === "OUTPUT_TOKEN_LIMIT") return 15_000;
  return retryable ? 30_000 : 20_000;
}

export function providerTimeoutCapMs(
  providerId: string,
  reasoning: ReasoningLevel,
  hasBinaryAttachment: boolean,
  coolingFallback: boolean
): number {
  if (coolingFallback) return hasBinaryAttachment ? 6_000 : 3_500;
  if (providerId === "gemini") {
    if (hasBinaryAttachment || reasoning === "high" || reasoning === "very-high") return 12_000;
    return 8_500;
  }
  if (providerId === "openrouter") return 10_000;
  return 10_000;
}
