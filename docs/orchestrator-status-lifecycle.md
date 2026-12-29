# Orchestrator Task Status Lifecycle

This document defines the allowed lifecycle for a task handled by the future AI ROOM orchestrator.

## Statuses

- `pending`: created and waiting to be picked up.
- `in_progress`: an agent is actively working on the task.
- `blocked`: work cannot continue until missing input, a correction, or a dependency is resolved.
- `completed`: required work and checks have finished, and any required human approval has been recorded.

## Allowed transitions

| Current status | Allowed next status | Reason |
| --- | --- | --- |
| `pending` | `in_progress` | An agent starts the task. |
| `in_progress` | `blocked` | A dependency, missing input, or review issue prevents progress. |
| `in_progress` | `completed` | Required work and checks are complete. |
| `blocked` | `pending` | The blocker is resolved and the task returns to the queue. |

A task must not move directly from `pending` to `completed`. A blocked task must not be marked completed without being resumed and checked.

## Implementation note

These rules are documentation only until the orchestrator enforces them in code. Do not treat this file as evidence that task-state validation or persistence is already implemented.
