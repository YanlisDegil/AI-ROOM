# Agent Handoff Contract

This document defines the minimum information passed between AI ROOM's specialist agents. It is a design contract for the future orchestrator; it does not mean independent agent execution is implemented yet.

## Shared task envelope

Every handoff should include:

- `taskId`: stable identifier for the task.
- `goal`: the requested outcome.
- `context`: relevant project information and constraints.
- `input`: the material the receiving agent must work on.
- `status`: `pending`, `in_progress`, `blocked`, or `completed`.
- `output`: the agent's result, or `null` until one exists.
- `issues`: known risks, errors, or missing information.

## Handoff order

1. **Planner** receives the user request and returns a scoped plan, dependencies, and acceptance criteria.
2. **Coder** receives the approved plan and produces a proposed implementation plus a concise change summary.
3. **Reviewer** inspects the proposal for correctness, security, and consistency. It returns either findings or an approval recommendation.
4. **Tester** checks the reviewed proposal against the acceptance criteria and reports which checks passed, failed, or were not run.

## Safety and approval rules

- An agent must not claim a check passed unless it was actually run.
- Missing context must be reported rather than invented.
- Provider credentials must never appear in agent input, output, logs, or client-side code.
- Changes that modify repository files must remain proposals until a human approves applying or merging them.
- A failed review or test sends the task back for correction; it must not be silently marked complete.

## Completion

A task is complete only when the required checks have recorded results and any required human approval has been received. This contract describes intended behavior; implementation and automated enforcement are separate work.
