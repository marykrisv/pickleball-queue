import type { ActiveCourt, Court, CourtSource, EmptyCourt, Matchup, PlayerId } from '../types';

export const MIN_COURTS = 1;
export const MAX_COURTS = 6;

/** True when a game is in progress on the court. */
export function isPlaying(court: Court): court is ActiveCourt {
  return court.teamA != null;
}

/** The players on a court (none if it is empty). */
export function playersOn(court: Court): PlayerId[] {
  return isPlaying(court) ? [...court.teamA, ...court.teamB] : [];
}

export function playersOnCourts(courts: readonly Court[]): PlayerId[] {
  return courts.flatMap(playersOn);
}

/** The court a player is on, if any. */
export function courtOf(courts: readonly Court[], id: PlayerId): ActiveCourt | undefined {
  return courts.filter(isPlaying).find((court) => playersOn(court).includes(id));
}

export function emptyCourt(id: number): EmptyCourt {
  return { id, teamA: null, teamB: null, source: null, startTime: null };
}

/** The court with a new game starting now. */
export function startGame(court: Court, matchup: Matchup, source: CourtSource): ActiveCourt {
  return {
    id: court.id,
    teamA: matchup.teamA,
    teamB: matchup.teamB,
    source,
    startTime: Date.now(),
  };
}

/** Exactly `count` courts, numbered from 1: existing ones first, then empty ones. */
export function setupCourts(courts: readonly Court[], count: number): Court[] {
  return Array.from({ length: count }, (_, i) =>
    i < courts.length ? { ...courts[i], id: i + 1 } : emptyCourt(i + 1)
  );
}

/**
 * Grows or shrinks the court list without losing anyone. When shrinking, a game
 * in progress on a removed court moves to an empty remaining court if there is
 * one; otherwise its players are returned in `displaced` so the caller can put
 * them back in line.
 */
export function resizeCourts(
  courts: readonly Court[],
  count: number
): { courts: Court[]; displaced: PlayerId[] } {
  const kept = courts.slice(0, count);
  const displaced: PlayerId[] = [];
  for (const removed of courts.slice(count)) {
    if (!isPlaying(removed)) continue;
    const freeIdx = kept.findIndex((court) => !isPlaying(court));
    if (freeIdx === -1) displaced.push(...playersOn(removed));
    else kept[freeIdx] = removed;
  }
  return { courts: setupCourts(kept, count), displaced };
}
