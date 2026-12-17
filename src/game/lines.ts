// The lines players wait in: the waiting line and, under bracket rules, the
// winners and losers queues.

import type { AppState, Bracket, LineKey, Lines, PlayerId } from '../types';
import { without } from '../util';
import { fixedPartners, keepPairsTogether } from './fixedPairs';
import { withoutFromGroups } from './lineUp';
import { usesSingleLine } from './queueTypes';

export const LINE_KEYS: readonly LineKey[] = ['waiting', 'winnersQueue', 'losersQueue'];

const BRACKET_QUEUE: Record<Bracket, 'winnersQueue' | 'losersQueue'> = {
  winners: 'winnersQueue',
  losers: 'losersQueue',
};

export function otherBracket(bracket: Bracket): Bracket {
  return bracket === 'winners' ? 'losers' : 'winners';
}

export function bracketQueue(state: AppState, bracket: Bracket): PlayerId[] {
  return state[BRACKET_QUEUE[bracket]];
}

/** Takes the given players out of whichever line or line-up group they are standing in. */
export function removeFromLines(state: AppState, ids: readonly PlayerId[]): AppState {
  return {
    ...state,
    groups: withoutFromGroups(state.groups, ids),
    waiting: without(state.waiting, ids),
    winnersQueue: without(state.winnersQueue, ids),
    losersQueue: without(state.losersQueue, ids),
  };
}

/**
 * Stands fixed pairs together once the given players have joined the lines. A
 * newcomer whose partner is in a different line moves to the partner's line,
 * and each pair then stands at the place of whichever partner is further ahead.
 */
export function reunitePairs(state: AppState, newcomers: readonly PlayerId[]): AppState {
  const partners = fixedPartners(state.players);
  const lines: Lines = {
    waiting: state.waiting,
    winnersQueue: state.winnersQueue,
    losersQueue: state.losersQueue,
  };
  const lineOf = (id: PlayerId) => LINE_KEYS.find((key) => lines[key].includes(id));

  for (const id of newcomers) {
    const partner = partners.get(id);
    const from = lineOf(id);
    const to = partner != null ? lineOf(partner) : undefined;
    if (!from || !to || from === to) continue;
    lines[from] = without(lines[from], [id]);
    lines[to] = [...lines[to], id];
  }
  for (const key of LINE_KEYS) lines[key] = keepPairsTogether(lines[key], partners);
  return { ...state, ...lines };
}

/**
 * Which bracket will fill the next court. The brackets take turns, but if the
 * one whose turn it is doesn't have four players and the other does, the other
 * goes so the court doesn't sit idle.
 */
export function getNextBracket(winnersCount: number, losersCount: number, turn: Bracket): Bracket {
  const turnCount = turn === 'winners' ? winnersCount : losersCount;
  const otherCount = turn === 'winners' ? losersCount : winnersCount;
  // With neither ready, keep showing whose turn it is rather than swapping on
  // counts that are about to change.
  return turnCount < 4 && otherCount >= 4 ? otherBracket(turn) : turn;
}

/**
 * Outside bracket rules everyone waits in one line, so fold the winners and
 * losers queues back into the waiting line.
 */
export function foldBracketsIntoWaiting(state: AppState): AppState {
  if (!usesSingleLine(state.queueType)) return state;
  if (state.winnersQueue.length === 0 && state.losersQueue.length === 0) return state;
  return {
    ...state,
    waiting: [...state.waiting, ...state.winnersQueue, ...state.losersQueue],
    winnersQueue: [],
    losersQueue: [],
  };
}
