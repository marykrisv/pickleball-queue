// Seating players on empty courts.

import type { AppState, CourtSource, PlayerId } from '../types';
import { replaceAt, shuffle, without } from '../util';
import { isPlaying, playersOnCourts, startGame } from './courts';
import {
  fixedPartners,
  keepPairsTogether,
  loneUnpaired,
  takeFromLine,
  waitingForPartner,
  type Partners,
} from './fixedPairs';
import {
  bracketQueue,
  foldBracketsIntoWaiting,
  getNextBracket,
  otherBracket,
  removeFromLines,
} from './lines';
import { groupPlayers, isFull, playersInGroups, startLineUpGames } from './lineUp';
import { usesSingleLine } from './queueTypes';
import {
  byTurnToPlay,
  courtDoneThisRound,
  mixedMatchup,
  pickRoundRobinFour,
  playedThisRound,
  waitingForRound,
} from './roundRobin';
import { freshMatchup } from './teams';

/** Fills every empty court that can be filled. Call after anything that changes who is in line. */
export function autoFillCourts(state: AppState): AppState {
  if (!state.started) return state;
  // Line-up mode only ever seats a group of four that lined up together.
  if (state.queueType === 'lineUp') return startLineUpGames(state);
  // Round robin fills every court together once the last game has finished.
  if (state.queueType === 'roundRobin' && !state.courts.some(isPlaying)) return startRound(state);

  let next = moveStragglersToBracket(state);
  for (;;) {
    const filled = fillEmptyCourts(next);
    // Filling a court can leave stragglers behind, and moving them can make
    // another court fillable, so repeat until neither changes anything.
    const moved = filled === next ? moveStragglersToBracket(next) : filled;
    if (moved === next) break;
    next = moved;
  }
  return unstickBrackets(next);
}

/** One pass over the courts, filling each empty one if four players are ready. */
function fillEmptyCourts(state: AppState): AppState {
  let next = state;
  for (let courtIdx = 0; courtIdx < next.courts.length; courtIdx++) {
    next = fillCourt(next, courtIdx) ?? next;
  }
  return next;
}

/** The state with a new game on the given court, or null if it can't be filled. */
function fillCourt(state: AppState, courtIdx: number): AppState | null {
  const court = state.courts[courtIdx];
  if (isPlaying(court) || courtDoneThisRound(state, court.id)) return null;

  const four = pickNextFour(state);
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
export function heldInLine(state: AppState): Set<PlayerId> {
  const partners = fixedPartners(state.players);
  const held = new Set([...waitingForPartner(partners, state.courts), ...waitingForRound(state)]);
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
export function pickNextFour(state: AppState): NextFour | null {
  if (state.queueType === 'lineUp') {
    const group = state.groups.find(isFull);
    return group ? { players: groupPlayers(group), source: 'line-up' } : null;
  }

  const partners = fixedPartners(state.players);
  const held = heldInLine(state);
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
  const other = otherBracket(turn);
  const turnQueue = ready(bracketQueue(state, turn));
  const otherQueue = ready(bracketQueue(state, other));
  const fromTurn = fourFromBracket(turnQueue, otherQueue, partners);
  if (fromTurn) return { players: fromTurn, source: turn, flipsBracket: true };

  // The bracket whose turn it is isn't ready: let the other one play so the
  // court doesn't sit idle. The turn doesn't pass, so it is tried first again
  // next time.
  const fromOther = fourFromBracket(otherQueue, turnQueue, partners);
  return fromOther && { players: fromOther, source: other };
}

/**
 * The next four from a bracket's queue. Fixed pairs never split, so an unpaired
 * player can only team up with another unpaired player. When the first unpaired
 * player in the queue would be passed over because the rest of their bracket is
 * fixed pairs, they take the first unpaired player from the other bracket as a
 * partner. Otherwise two unpaired players who land in different brackets
 * would each wait for a partner who never comes.
 */
function fourFromBracket(
  queue: readonly PlayerId[],
  otherQueue: readonly PlayerId[],
  partners: Partners
): PlayerId[] | null {
  const four = takeFromLine(queue, 4, partners);

  const unpairedIn = (line: readonly PlayerId[]) =>
    line.filter((id) => {
      const partner = partners.get(id);
      return partner == null || !line.includes(partner);
    });
  const [firstUnpaired] = unpairedIn(queue);
  const borrowed = unpairedIn(otherQueue)[0];
  const queueHasPair = unpairedIn(queue).length < queue.length;
  if (firstUnpaired == null || borrowed == null || !queueHasPair) return four;

  // Passed over: left out although someone behind them in the queue is playing.
  const at = queue.indexOf(firstUnpaired);
  const passedOver = four ? !four.includes(firstUnpaired) && four.some((id) => queue.indexOf(id) > at) : true;
  if (!passedOver) return four;

  const withPartner = [...queue.slice(0, at + 1), borrowed, ...queue.slice(at + 1)];
  return takeFromLine(withPartner, 4, partners) ?? four;
}

/**
 * Starts a round robin round: every court that can be filled gets a game at
 * once. Places go to whoever sat out the round before, then to those who have
 * sat out the most, so sitting out is shared around.
 */
function startRound(state: AppState): AppState {
  const partners = fixedPartners(state.players);
  const counted = countSitOuts(state);
  const line = byTurnToPlay(counted);

  // As many full courts as the line allows, keeping fixed pairs whole.
  let playing: PlayerId[] | null = null;
  for (let courts = Math.min(state.courts.length, Math.floor(line.length / 4)); courts > 0; courts--) {
    playing = takeFromLine(line, courts * 4, partners);
    if (playing) break;
  }
  if (!playing) return state;

  // Split those playing into fours that have shared a court the least.
  let courts = counted.courts;
  let unseated = playing;
  for (let courtIdx = 0; unseated.length >= 4; courtIdx++) {
    const four = pickRoundRobinFour(unseated, state.pairings, partners);
    if (!four) break;
    const matchup = mixedMatchup(four, state.pairings, partners);
    courts = replaceAt(courts, courtIdx, startGame(courts[courtIdx], matchup, 'round-robin'));
    unseated = without(unseated, four);
  }

  return {
    ...counted,
    courts,
    // Those sitting out keep their order, so they are first in line next round.
    waiting: without(line, without(playing, unseated)),
    roundStartGame: state.history.length,
  };
}

/**
 * Adds a sit-out to everyone in line who didn't play in the round that has
 * just finished, and ends the sit-out streak of those who did. Nothing is
 * counted if no game has finished since the round started (the first round,
 * or a round that was abandoned).
 */
function countSitOuts(state: AppState): AppState {
  if (state.history.length <= state.roundStartGame) return state;
  const inLine = new Set(state.waiting);
  return {
    ...state,
    players: state.players.map((p) => {
      if (!inLine.has(p.id)) return p;
      return playedThisRound(state, p.id)
        ? { ...p, sitOutStreak: 0 }
        : { ...p, sitOuts: p.sitOuts + 1, sitOutStreak: p.sitOutStreak + 1 };
    }),
  };
}

/**
 * Round robin: the people in line who are sure of a place in the next round —
 * those sitting this one out, as far as the courts go round.
 */
export function playsNextRound(state: AppState): PlayerId[] {
  if (state.queueType !== 'roundRobin' || !state.started) return [];
  // Someone with nobody to team up with has no place, however long they have waited.
  const cantPlay = loneUnpaired(state.players);
  const sittingOut = byTurnToPlay(state).filter(
    (id) => id !== cantPlay && !playedThisRound(state, id)
  );
  return sittingOut.slice(0, state.courts.length * 4);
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
    ...playersInGroups(state.groups),
    ...playersOnCourts(state.courts),
  ]);
  const stranded = state.players
    .filter((player) => !player.resting && !placed.has(player.id))
    .map((player) => player.id);
  if (stranded.length === 0) return state;

  const waiting = keepPairsTogether([...state.waiting, ...stranded], fixedPartners(state.players));
  return autoFillCourts(foldBracketsIntoWaiting({ ...state, waiting }));
}
