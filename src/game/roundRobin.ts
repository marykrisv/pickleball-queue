// Round robin: everyone comes off after each game, the courts finish the round
// before new games start, and the next fours and their teams are chosen so
// people play with and against different players. Sitting out is shared
// around: the people who have sat out least are the next to sit out.

import type { AppState, Matchup, Pairings, PairStats, PlayerId, Team } from '../types';
import { lowestBy, pickRandom } from '../util';
import { isPlaying } from './courts';
import { fixedPartners, keepPairsTogether, takeFromLine, type Partners } from './fixedPairs';
import { sitOutsForTurn } from './players';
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

/** True if the player has finished a game in the round now being played. */
export function playedThisRound(state: AppState, id: PlayerId): boolean {
  const lastGame = state.lastGameOf[id];
  return lastGame != null && lastGame > state.roundStartGame;
}

/**
 * Round robin is played in rounds: players who come off a court wait until
 * every court has finished, so the next games start together and the players
 * from different courts are mixed. Returns the players in line who are waiting
 * for the round to finish.
 *
 * People who are sitting the round out, or who arrived during it, haven't
 * played in it. Four of them can start without waiting on a court that hasn't
 * been used this round (see courtDoneThisRound).
 */
export function waitingForRound(state: AppState): Set<PlayerId> {
  if (state.queueType !== 'roundRobin' || !state.courts.some(isPlaying)) return new Set();
  return new Set(state.waiting.filter((id) => playedThisRound(state, id)));
}

/**
 * True if the court has already had a game this round and the round is still
 * going. It stays empty until the round ends, even with people sitting out, so
 * the courts stay in step. A court that hasn't been used this round (a newly
 * added one, say) can take a game straight away.
 */
export function courtDoneThisRound(state: AppState, courtId: number): boolean {
  if (state.queueType !== 'roundRobin' || !state.courts.some(isPlaying)) return false;
  // History is newest first.
  const finishedThisRound = state.history.slice(0, Math.max(0, state.history.length - state.roundStartGame));
  return finishedThisRound.some((game) => game.court === courtId);
}

/**
 * The waiting line in the order people get a place in the next round:
 * whoever sat out the round just played goes first, longest wait first, then
 * whoever has sat out the most rounds. So when some have to sit out it is the
 * people who have sat out the least, and nobody is left waiting round after
 * round.
 */
export function byTurnToPlay(state: AppState): PlayerId[] {
  const byId = new Map(state.players.map((player) => [player.id, player]));
  const rank = (id: PlayerId) => {
    const player = byId.get(id);
    return [
      playedThisRound(state, id) ? 1 : 0,
      -(player?.sitOutStreak ?? 0),
      -(player ? sitOutsForTurn(player) : 0),
    ];
  };
  // Array.sort is stable, so people who rank the same keep their place in line.
  const ordered = [...state.waiting].sort((a, b) => {
    const rankA = rank(a);
    const rankB = rank(b);
    return rankA[0] - rankB[0] || rankA[1] - rankB[1] || rankA[2] - rankB[2];
  });
  // A fixed pair takes the turn of whichever partner is further ahead.
  return keepPairsTogether(ordered, fixedPartners(state.players));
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
