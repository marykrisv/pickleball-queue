// Saving and restoring sessions in the browser's localStorage.

import { reclaimStrandedPlayers } from '../game/fillCourts';
import { restorePlayer } from '../game/players';
import { resolveQueueType } from '../game/queueTypes';
import { uid } from '../util';
import type {
  AppState,
  ArchivedSession,
  GameRecord,
  LineUpGroup,
  PlayerId,
  SavedState,
} from '../types';
import { initialState } from './initialState';

const LIVE_STATE_KEY = 'pickleball_live_state_v1';
export const SESSIONS_KEY = 'pickleball_sessions_v1';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The session in progress when the page was last open, brought up to date with
 * the current state shape. Null if there is none, or it can't be read.
 */
export function loadLiveState(): AppState | null {
  try {
    const raw = localStorage.getItem(LIVE_STATE_KEY);
    const saved: unknown = raw ? JSON.parse(raw) : null;
    return isRecord(saved) ? restoreState(saved) : null;
  } catch {
    return null;
  }
}

export function saveLiveState(state: AppState): void {
  const { undoStack: _undoStack, toast: _toast, ...saved } = state;
  try {
    localStorage.setItem(LIVE_STATE_KEY, JSON.stringify(saved satisfies SavedState));
  } catch {
    // Storage is full or unavailable; the session carries on unsaved.
  }
}

/** A line-up group as saved; one saved before sides could be set is split two and two. */
function restoreGroup(saved: Partial<LineUpGroup> & { players?: PlayerId[] }): LineUpGroup {
  const ids = (list: unknown): PlayerId[] => (Array.isArray(list) ? list : []);
  const inOrder = ids(saved.players);
  if (inOrder.length > 0) {
    return { id: saved.id ?? uid(), teamA: inOrder.slice(0, 2), teamB: inOrder.slice(2, 4) };
  }
  return { id: saved.id ?? uid(), teamA: ids(saved.teamA), teamB: ids(saved.teamB) };
}

/** Builds a full state from saved data, filling in anything older versions didn't save. */
function restoreState(saved: Record<string, unknown>): AppState {
  // The undo stack and toast belong to a page load, so they are never restored.
  const { undoStack: _undoStack, toast: _toast, ...fields } = saved;
  const state = { ...initialState(), ...fields } as AppState;

  state.players = state.players.map(restorePlayer);
  state.groups = Array.isArray(state.groups) ? state.groups.map(restoreGroup) : [];
  // Dates are saved as strings.
  state.history = state.history.map((game: GameRecord) => ({ ...game, time: new Date(game.time) }));
  if (state.nextBracket !== 'losers') state.nextBracket = 'winners';
  state.queueType = resolveQueueType(state);

  return reclaimStrandedPlayers(state);
}

export function loadArchivedSessions(): ArchivedSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    const sessions: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(sessions) ? sessions : [];
  } catch {
    return [];
  }
}

/** Returns false if the sessions couldn't be saved. */
export function saveArchivedSessions(sessions: ArchivedSession[]): boolean {
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
    return true;
  } catch {
    return false;
  }
}
