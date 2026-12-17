import type { Player, QueueType } from '../types';

export const QUEUE_TYPES: readonly QueueType[] = ['winnersStay', 'brackets', 'roundRobin', 'lineUp'];

export function isQueueType(value: unknown): value is QueueType {
  return QUEUE_TYPES.includes(value as QueueType);
}

/** True when there are no winners and losers queues (every type but brackets). */
export function usesSingleLine(queueType: QueueType): boolean {
  return queueType !== 'brackets';
}

/** Brackets need this many players to keep every court busy. */
export function bracketsMinPlayers(numCourts: number): number {
  return 4 * numCourts + 4;
}

/**
 * Below the minimum, winners/losers brackets leave courts idle between games
 * (a bracket needs four people before it can play).
 */
export function tooFewForBrackets(playerCount: number, numCourts: number): boolean {
  return playerCount < bracketsMinPlayers(numCourts);
}

/**
 * The queue type of a saved session. Sessions saved before the type was a
 * setting (when it was picked automatically from the number of players) resolve
 * to whichever rules they were already playing under.
 */
export function resolveQueueType(saved: {
  queueType?: unknown;
  players: readonly Player[];
  numCourts: number;
}): QueueType {
  if (isQueueType(saved.queueType)) return saved.queueType;
  return tooFewForBrackets(saved.players.length, saved.numCourts) ? 'winnersStay' : 'brackets';
}
