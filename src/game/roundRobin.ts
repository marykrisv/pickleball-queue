// Round robin: everyone comes off after each game, the courts finish the round
// before new games start, and the next fours and their teams are chosen so
// people play with and against different players.

import type { AppState, Matchup, Pairings, PairStats, PlayerId, Team } from '../types';
import { lowestBy, pickRandom } from '../util';
import { isPlaying } from './courts';
import { takeFromLine, type Partners } from './fixedPairs';
import { possibleMatchups } from './teams';

/** How far past the first four in line round robin may look to avoid repeats. */
const LOOKAHEAD = 2;

const NEVER_MET: PairStats = { partner: 0, opponent: 0 };

const pairKey = (a: PlayerId, b: PlayerId) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** How often two players have been partners / opponents this round. */
export function pairStats(pairings: Pairings, a: PlayerId, b: PlayerId): PairStats {
  return pairings[pairKey(a, b)] ?? NEVER_MET;
}

/** A new pairings map with one finished game added. */
export function recordPairings(pairings: Pairings, teamA: Team, teamB: Team): Pairings {
  const next = { ...pairings };
  const count = (a: PlayerId, b: PlayerId, as: keyof PairStats) => {
    const stats = pairStats(next, a, b);
    next[pairKey(a, b)] = { ...stats, [as]: stats[as] + 1 };
  };
  count(teamA[0], teamA[1], 'partner');
  count(teamB[0], teamB[1], 'partner');
  for (const a of teamA) for (const b of teamB) count(a, b, 'opponent');
  return next;
}

/**
 * Round robin is played in rounds. Players who come off a court wait until
 * every game that was under way at that moment has finished, so the next games
 * start together and the players from different courts are mixed. Returns the
 * players in line who are still waiting for those games.
 */
export function waitingForRound(state: AppState): Set<PlayerId> {
  const waiting = new Set<PlayerId>();
  if (state.queueType !== 'roundRobin') return waiting;

  const gamesInProgress = state.courts.filter(isPlaying);
  if (gamesInProgress.length === 0) return waiting;
  const earliestStart = Math.min(...gamesInProgress.map((court) => court.startTime ?? 0));

  for (const id of state.waiting) {
    const cameOffAt = lastGameEnd(state, id);
    if (cameOffAt != null && earliestStart < cameOffAt) waiting.add(id);
  }
  return waiting;
}

/** When the player's last game this round finished (ms since epoch), or null if they haven't played. */
function lastGameEnd(state: AppState, id: PlayerId): number | null {
  const gameNumber = state.lastGameOf[id];
  if (gameNumber == null) return null;
  // History is newest first; game numbers count up from 1.
  const game = state.history[state.history.length - gameNumber];
  return game ? new Date(game.time).getTime() : null;
}

/**
 * Picks the next four for a round robin court, or null if four can't be found.
 * The first in line always plays; the other three come from the next few in
 * line, choosing the group that has shared a court the least. Ties go to
 * whoever is nearest the front, so with no history it is simply the first four.
 * Fixed pairs are kept whole. Deterministic, so the UI can show exactly who is
 * up next.
 */
export function pickRoundRobinFour(
  waiting: readonly PlayerId[],
  pairings: Pairings,
  partners: Partners
): PlayerId[] | null {
  if (waiting.length < 4) return null;

  const inLine = new Set(waiting);
  const keepsPairsWhole = (group: PlayerId[]) =>
    group.every((id) => {
      const partner = partners.get(id);
      return partner == null || !inLine.has(partner) || group.includes(partner);
    });
  const timesMet = (a: PlayerId, b: PlayerId) => {
    const { partner, opponent } = pairStats(pairings, a, b);
    return partner + opponent;
  };
  const timesGroupMet = (group: PlayerId[]) => {
    let total = 0;
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) total += timesMet(group[i], group[j]);
    }
    return total;
  };

  const [first, ...candidates] = waiting.slice(0, 4 + LOOKAHEAD);
  let best: PlayerId[] | null = null;
  let bestScore = Infinity;
  // Every trio of candidates, nearest the front first.
  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      for (let k = j + 1; k < candidates.length; k++) {
        const group = [first, candidates[i], candidates[j], candidates[k]];
        if (!keepsPairsWhole(group)) continue;
        const score = timesGroupMet(group);
        if (score < bestScore) {
          bestScore = score;
          best = group;
        }
      }
    }
  }
  // Nothing near the front keeps the pairs whole — take the earliest group that does.
  return best ?? takeFromLine(waiting, 4, partners);
}

/**
 * Splits four players into the teams whose partners have teamed up least;
 * among equals, the teams whose opponents have faced each other least.
 */
export function mixedMatchup(
  four: readonly PlayerId[],
  pairings: Pairings,
  partners: Partners
): Matchup {
  const timesPartnered = ({ teamA, teamB }: Matchup) =>
    pairStats(pairings, teamA[0], teamA[1]).partner + pairStats(pairings, teamB[0], teamB[1]).partner;
  const timesOpposed = ({ teamA, teamB }: Matchup) => {
    let total = 0;
    for (const a of teamA) for (const b of teamB) total += pairStats(pairings, a, b).opponent;
    return total;
  };
  const leastPartnered = lowestBy(possibleMatchups(four, partners), timesPartnered);
  return pickRandom(lowestBy(leastPartnered, timesOpposed));
}
