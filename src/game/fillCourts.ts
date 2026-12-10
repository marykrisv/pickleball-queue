// Seating players on empty courts.

import type { AppState, CourtSource, PlayerId } from '../types';
import { replaceAt, shuffle } from '../util';
import { isPlaying, playersOnCourts, startGame } from './courts';
import { fixedPartners, keepPairsTogether, takeFromLine, waitingForPartner } from './fixedPairs';
import {
  bracketQueue,
  foldBracketsIntoWaiting,
  getNextBracket,
  otherBracket,
  removeFromLines,
} from './lines';
import { usesSingleLine } from './queueTypes';
import { mixedMatchup, pickRoundRobinFour, waitingForRound } from './roundRobin';
import { freshMatchup } from './teams';

/** Fills every empty court that can be filled. Call after anything that changes who is in line. */
export function autoFillCourts(state: AppState): AppState {
  if (!state.started) return state;

  // Round robin starts a round's games together, so who is waiting for the
  // round is settled once, before any court is filled. Checking again after the
  // first court fills would make everyone else wait for that new game.
  const forRound = waitingForRound(state);

  let next = moveStragglersToBracket(state);
  for (;;) {
    const filled = fillEmptyCourts(next, forRound);
    // Filling a court can leave stragglers behind, and moving them can make
    // another court fillable, so repeat until neither changes anything.
    const moved = filled === next ? moveStragglersToBracket(next) : filled;
    if (moved === next) break;
    next = moved;
  }
  return unstickBrackets(next);
}

/** One pass over the courts, filling each empty one if four players are ready. */
function fillEmptyCourts(state: AppState, forRound: ReadonlySet<PlayerId>): AppState {
  let next = state;
  for (let courtIdx = 0; courtIdx < next.courts.length; courtIdx++) {
    next = fillCourt(next, courtIdx, forRound) ?? next;
  }
  return next;
}

/** The state with a new game on the given court, or null if it can't be filled. */
function fillCourt(
  state: AppState,
  courtIdx: number,
  forRound: ReadonlySet<PlayerId>
): AppState | null {
  const court = state.courts[courtIdx];
  if (isPlaying(court)) return null;

  const four = pickNextFour(state, forRound);
  if (!four) return null;

  const matchup =
    state.queueType === 'roundRobin'
      ? mixedMatchup(four.players, state.pairings, fixedPartners(state.players))
      : freshMatchup(shuffle(four.players), state.players);

  return {
    ...removeFromLines(state, four.players),
    nextBracket: four.flipsBracket ? otherBracket(state.nextBracket) : state.nextBracket,
    courts: replaceAt(state.courts, courtIdx, startGame(court, matchup, four.source)),
  };
}

interface NextFour {
  players: PlayerId[];
  source: CourtSource;
  /** True when a bracket took its turn, so the other bracket goes next. */
  flipsBracket?: boolean;
}

/**
 * Players in line who can't go on a court yet: those whose fixed partner is
 * still playing and, in round robin, those waiting for the round to finish.
 * A fixed pair waits together.
 */
export function heldInLine(
  state: AppState,
  forRound: ReadonlySet<PlayerId> = waitingForRound(state)
): Set<PlayerId> {
  const partners = fixedPartners(state.players);
  const held = new Set([...waitingForPartner(partners, state.courts), ...forRound]);
  for (const id of [...held]) {
    const partner = partners.get(id);
    if (partner != null) held.add(partner);
  }
  return held;
}

/**
 * The next four players to go on a court, under the session's queue type, or
 * null if four aren't ready. Players who are held in line are passed over.
 */
export function pickNextFour(
  state: AppState,
  forRound: ReadonlySet<PlayerId> = waitingForRound(state)
): NextFour | null {
  const partners = fixedPartners(state.players);
  const held = heldInLine(state, forRound);
  const ready = (line: readonly PlayerId[]) => line.filter((id) => !held.has(id));
  const waiting = ready(state.waiting);

  if (state.queueType === 'roundRobin') {
    const players = pickRoundRobinFour(waiting, state.pairings, partners);
    return players && { players, source: 'round-robin' };
  }

  if (state.queueType === 'winnersStay') {
    const players = takeFromLine(waiting, 4, partners);
    return players && { players, source: 'waiting' };
  }

  // Brackets: those who haven't played yet go first.
  const newcomers = takeFromLine(waiting, 4, partners);
  if (newcomers) return { players: newcomers, source: 'initial' };

  // Then the brackets take turns.
  const turn = state.nextBracket;
  const fromTurn = takeFromLine(ready(bracketQueue(state, turn)), 4, partners);
  if (fromTurn) return { players: fromTurn, source: turn, flipsBracket: true };

  // The bracket whose turn it is isn't ready: let the other one play so the
  // court doesn't sit idle. The turn doesn't pass, so it is tried first again
  // next time.
  const other = otherBracket(turn);
  const fromOther = takeFromLine(ready(bracketQueue(state, other)), 4, partners);
  return fromOther && { players: fromOther, source: other };
}

/**
 * Brackets only. Fewer than four people left in the waiting line can't fill a
 * court on their own, so they join the bracket that is up next.
 */
function moveStragglersToBracket(state: AppState): AppState {
  if (!state.started || usesSingleLine(state.queueType)) return state;
  if (state.waiting.length === 0 || state.waiting.length >= 4) return state;

  const bracket = getNextBracket(
    state.winnersQueue.length,
    state.losersQueue.length,
    state.nextBracket
  );
  return bracket === 'losers'
    ? { ...state, losersQueue: [...state.losersQueue, ...state.waiting], waiting: [] }
    : { ...state, winnersQueue: [...state.winnersQueue, ...state.waiting], waiting: [] };
}

/**
 * Brackets only. If no game is in progress and neither bracket can field four,
 * no result will ever arrive to change that (e.g. 4-7 players on one court end
 * up with 2 winners and 2 losers). Play one game with the brackets combined,
 * next-up bracket first, rather than leaving everyone stuck.
 */
function unstickBrackets(state: AppState): AppState {
  if (!state.started || state.queueType !== 'brackets') return state;
  if (state.courts.length === 0 || state.courts.some(isPlaying)) return state;

  const turn = state.nextBracket;
  const everyone = [
    ...bracketQueue(state, turn),
    ...bracketQueue(state, otherBracket(turn)),
    ...state.waiting,
  ];
  const four = takeFromLine(everyone, 4, fixedPartners(state.players));
  if (!four) return state;

  const matchup = freshMatchup(shuffle(four), state.players);
  return {
    ...removeFromLines(state, four),
    courts: replaceAt(state.courts, 0, startGame(state.courts[0], matchup, 'mixed')),
  };
}

/**
 * Every active player should be on a court or in a line. Sessions saved before
 * court removal was fixed can contain players who are in neither; put them back
 * at the end of the waiting line and seat them if a court is free.
 */
export function reclaimStrandedPlayers(state: AppState): AppState {
  const placed = new Set([
    ...state.waiting,
    ...state.winnersQueue,
    ...state.losersQueue,
    ...playersOnCourts(state.courts),
  ]);
  const stranded = state.players
    .filter((player) => !player.resting && !placed.has(player.id))
    .map((player) => player.id);
  if (stranded.length === 0) return state;

  const waiting = keepPairsTogether([...state.waiting, ...stranded], fixedPartners(state.players));
  return autoFillCourts(foldBracketsIntoWaiting({ ...state, waiting }));
}
