import type { AddProgressDto, ProgressOpDto, ProgressResultDto } from '../shared';
import { ApiError, api } from '../api/client';
import { uuidv4 } from '../api/uuid';
import { outbox } from './storage';

export type ProgressAction =
  | { kind: 'completeGoal'; goalId: string }
  | { kind: 'uncompleteGoal'; goalId: string }
  | { kind: 'completeCheckpoint'; goalId: string; checkpointId: string }
  | { kind: 'uncompleteCheckpoint'; goalId: string; checkpointId: string }
  | { kind: 'addValue'; goalId: string; value: number };

export function progressPath(a: ProgressAction): string {
  const g = `/goals/${encodeURIComponent(a.goalId)}`;
  switch (a.kind) {
    case 'completeGoal':
      return `${g}/complete`;
    case 'uncompleteGoal':
      return `${g}/uncomplete`;
    case 'completeCheckpoint':
      return `${g}/checkpoints/${encodeURIComponent(a.checkpointId)}/complete`;
    case 'uncompleteCheckpoint':
      return `${g}/checkpoints/${encodeURIComponent(a.checkpointId)}/uncomplete`;
    case 'addValue':
      return `${g}/progress`;
  }
}

export type SubmitOutcome = { status: 'done'; result: ProgressResultDto } | { status: 'queued'; clientOpId: string };

/**
 * Sends ONE progress mutation with the given clientOpId (generate it once per user intent!).
 * Network failure → stored in the outbox with the same clientOpId and replayed later.
 */
export async function submitProgress(action: ProgressAction, clientOpId: string = uuidv4()): Promise<SubmitOutcome> {
  const op: ProgressOpDto = { clientOpId, clientTimestamp: new Date().toISOString() };
  const body: ProgressOpDto | AddProgressDto = action.kind === 'addValue' ? { ...op, value: action.value } : op;
  const path = progressPath(action);
  try {
    const result = await api.post<ProgressResultDto>(path, body);
    return { status: 'done', result };
  } catch (e) {
    if (e instanceof ApiError && e.isNetwork) {
      await outbox.enqueue({ clientOpId, path, body: body as unknown as Record<string, unknown>, label: action.kind });
      return { status: 'queued', clientOpId };
    }
    throw e;
  }
}
