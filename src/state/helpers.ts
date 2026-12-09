// Small building blocks shared by the action handlers.

import { emptyCourt, playersOn } from '../game/courts';
import { reunitePairs } from '../game/lines';
import type { AppState, Court, PlayerId, Toast, UndoEntry } from '../types';

const MAX_UNDO = 30;

export function toast(msg: string): Toast {
  return { msg, ts: Date.now() };
}

/** The state unchanged apart from a message to show. */
export function withToast(state: AppState, msg: string): AppState {
  return { ...state, toast: toast(msg) };
}

/** The undo stack with the current state saved on top, to restore if `label` is undone. */
export function undoStackWith(state: AppState, label: string): UndoEntry[] {
  const { undoStack, toast: _toast, ...saved } = state;
  return [...undoStack, { data: structuredClone(saved), label }].slice(-MAX_UNDO);
}

/**
 * Ends, without a result, any game that one of the given players is in. The
 * rest of the foursome goes to the front of the waiting line; the given
 * players themselves are left for the caller to place.
 */
export function abandonGamesOf(state: AppState, ids: readonly PlayerId[]): AppState {
  const courts: Court[] = [];
  const released: PlayerId[] = [];
  for (const court of state.courts) {
    const onCourt = playersOn(court);
    if (!onCourt.some((id) => ids.includes(id))) {
      courts.push(court);
      continue;
    }
    released.unshift(...onCourt.filter((id) => !ids.includes(id)).reverse());
    courts.push(emptyCourt(court.id));
  }
  return reunitePairs({ ...state, courts, waiting: [...released, ...state.waiting] }, released);
}
