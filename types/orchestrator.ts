/**
 * Shared task types for the AI ROOM orchestrator.
 * Keep these values aligned with docs/orchestrator-status-lifecycle.md.
 */
export const AGENT_TASK_STATUSES = [
  "pending",
  "in_progress",
  "blocked",
  "completed",
] as const;

export type AgentTaskStatus = (typeof AGENT_TASK_STATUSES)[number];

/**
 * Creates a unique ID for a task in the current runtime.
 * Uses the built-in Web Crypto API; no external package or API key is needed.
 */
export function createAgentTaskId(): string {
  return `task_${globalThis.crypto.randomUUID()}`;
}

export interface AgentTask {
  taskId: string;
  goal: string;
  context: Record<string, unknown>;
  input: unknown;
  status: AgentTaskStatus;
  output: unknown | null;
  issues: string[];
}

/**
 * Creates a new task in the initial pending state.
 */
export function createAgentTask(
  goal: string,
  input: unknown,
  context: Record<string, unknown> = {},
): AgentTask {
  return {
    taskId: createAgentTaskId(),
    goal,
    context,
    input,
    status: "pending",
    output: null,
    issues: [],
  };
}
