// Session-wide actions: settings, starting and resetting play, undo.

import { emptyCourt, MAX_COURTS, MIN_COURTS, resizeCourts, setupCourts } from '../../game/courts';
import { autoFillCourts } from '../../game/fillCourts';
import { fixedPartners, keepPairsTogether } from '../../game/fixedPairs';
import { foldBracketsIntoWaiting, reunitePairs } from '../../game/lines';
import { foldGroupsIntoWaiting } from '../../game/lineUp';
import { MIN_PLAYERS_TO_START } from '../../game/players';
import type { AppState } from '../../types';
import { shuffle } from '../../util';
import type { ActionOf } from '../actions';
import { initialState } from '../initialState';
import { toast, undoStackWith, withToast } from '../helpers';

export function setQueueType(state: AppState, { value }: ActionOf<'SET_QUEUE_TYPE'>): AppState {
  if (value === state.queueType) return state;
  // Groups belong to line-up mode; leaving it puts everyone back in one line.
  const from = state.queueType === 'lineUp' ? foldGroupsIntoWaiting(state) : state;
  return autoFillCourts(
    foldBracketsIntoWaiting({
      ...from,
      undoStack: undoStackWith(state, 'change queue type'),
      queueType: value,
      // A round robin round starts from here: nobody has played in it yet.
      roundStartGame: state.history.length,
      // Win streaks only mean something under winners-stay rules; start them
      // fresh so a streak earned under other rules can't rotate anyone off.
      players: state.players.map((p) => ({ ...p, consecutiveWins: 0 })),
    })
  );
}

export function setNumCourts(state: AppState, { value }: ActionOf<'SET_NUM_COURTS'>): AppState {
  // Ignore anything that isn't a whole number (e.g. a field cleared mid-edit)
  // rather than guessing a count and closing courts by accident.
  if (!Number.isInteger(value)) return state;
  const numCourts = Math.max(MIN_COURTS, Math.min(MAX_COURTS, value));
  if (numCourts === state.numCourts) return state;

  const next: AppState = {
    ...state,
    undoStack: undoStackWith(state, 'change court count'),
    numCourts,
  };
  if (!state.started) return next;

  const { courts, displaced } = resizeCourts(state.courts, numCourts);
  const resized: AppState = { ...next, courts };
  if (displaced.length > 0) {
    // Their game was cut short, so they go to the front of the line.
    const closed = state.numCourts - numCourts;
    const what = closed === 1 ? 'Court' : `${closed} courts`;
    resized.waiting = [...displaced, ...state.waiting];
    const where = state.queueType === 'lineUp' ? 'the top of the waitlist' : 'the front of the line';
    resized.toast = toast(`${what} removed — ${displaced.length} players moved to ${where}`);
  }
  return autoFillCourts(foldBracketsIntoWaiting(reunitePairs(resized, displaced)));
}

export function startGames(state: AppState): AppState {
  const activePlayers = state.players.filter((p) => !p.resting);
  if (activePlayers.length < MIN_PLAYERS_TO_START) {
    return withToast(state, `Need at least ${MIN_PLAYERS_TO_START} active players to start`);
  }
  return autoFillCourts({
    ...state,
    undoStack: undoStackWith(state, 'start games'),
    started: true,
    // The line is drawn at random, except in line-up mode where players choose their own groups.
    waiting:
      state.queueType === 'lineUp'
        ? state.waiting
        : keepPairsTogether(shuffle(state.waiting), fixedPartners(state.players)),
    nextBracket: 'winners',
    courts: setupCourts(state.courts, state.numCourts),
  });
}

/** Clears every game, queue and stat, keeping the players (and their fixed pairs). */
export function resetRound(state: AppState): AppState {
  const activeIds = state.players.filter((p) => !p.resting).map((p) => p.id);
  return {
    ...state,
    undoStack: undoStackWith(state, 'reset round'),
    started: false,
    waiting: keepPairsTogether(activeIds, fixedPartners(state.players)),
    groups: [],
    winnersQueue: [],
    losersQueue: [],
    nextBracket: 'winners',
    courts: state.courts.map((court) => emptyCourt(court.id)),
    history: [],
    pairings: {},
    lastGameOf: {},
    roundStartGame: 0,
    players: state.players.map((p) => ({
      ...p,
      sitOuts: 0,
      sitOutStreak: 0,
      sitOutCredit: 0,
      wins: 0,
      losses: 0,
      gamesPlayed: 0,
      consecutiveWins: 0,
      bestStreak: 0,
    })),
  };
}

/** A blank session that keeps the queue type, with the old one saved for undo. */
export function freshSession(state: AppState, undoLabel: string): AppState {
  return {
    ...initialState(),
    queueType: state.queueType,
    undoStack: undoStackWith(state, undoLabel),
  };
}

/** Resets the live session once it has been archived to Past Sessions. */
export function endSession(state: AppState, { msg }: ActionOf<'END_SESSION_LOCAL'>): AppState {
  return { ...freshSession(state, 'end session'), toast: toast(msg || 'Session ended') };
}

export function undo(state: AppState): AppState {
  const last = state.undoStack.at(-1);
  if (!last) return withToast(state, 'Nothing to undo');
  return {
    ...last.data,
    undoStack: state.undoStack.slice(0, -1),
    toast: toast(`Undid: ${last.label}`),
  };
}
