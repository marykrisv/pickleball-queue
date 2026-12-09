// Winners stay: the winners stay on the court and split up to face the next
// two in line, and come off after a streak.

import type { Matchup, Player, PlayerId, Team } from '../types';
import { lowestBy, pickRandom, shuffle } from '../util';
import { takeFromLine, type Partners } from './fixedPairs';
import { partneredLastGame } from './players';

/** A player comes off once they have won this many games in a row. */
export const STREAK_LIMIT = 2;

interface StayPlan {
  /** The winners staying on: none, one (their partner rotated off) or both. */
  staying: readonly PlayerId[];
  /** True when the winners are a fixed pair, who never split. */
  winnersAreFixedPair: boolean;
  waiting: readonly PlayerId[];
  partners: Partners;
  players: readonly Player[];
}

/**
 * The next game on a court whose winners are staying on, or null if one can't
 * be formed from the waiting line.
 */
export function planWinnersStayGame(plan: StayPlan): Matchup | null {
  if (plan.staying.length === 2) return bothWinnersStay(plan);
  if (plan.staying.length === 1) return oneWinnerStays(plan);
  return null;
}

/**
 * Two winners normally split and each takes one of the next two singles in
 * line. They stay together instead when they are a fixed pair, when a fixed
 * pair is first in line (the two pairs play as teams), or when the line
 * doesn't have two singles to split with.
 */
function bothWinnersStay({
  staying,
  winnersAreFixedPair,
  waiting,
  partners,
  players,
}: StayPlan): Matchup | null {
  const [winner1, winner2] = staying;
  const hasPartnerInLine = (id: PlayerId) => {
    const partner = partners.get(id);
    return partner != null && waiting.includes(partner);
  };
  const singles = waiting.filter((id) => !hasPartnerInLine(id));
  const pairIsFirstInLine = waiting.length > 0 && hasPartnerInLine(waiting[0]);

  if (!winnersAreFixedPair && !pairIsFirstInLine && singles.length >= 2) {
    // Split the winners, giving each the newcomer who repeats fewer partners.
    const wasPartner = partneredLastGame(players);
    const [new1, new2] = shuffle(singles.slice(0, 2));
    const repeats = (wasPartner(winner1, new1) ? 1 : 0) + (wasPartner(winner2, new2) ? 1 : 0);
    const repeatsIfSwapped = (wasPartner(winner1, new2) ? 1 : 0) + (wasPartner(winner2, new1) ? 1 : 0);
    return repeatsIfSwapped < repeats
      ? { teamA: [winner1, new2], teamB: [winner2, new1] }
      : { teamA: [winner1, new1], teamB: [winner2, new2] };
  }

  const opponents = takeFromLine(waiting, 2, partners);
  return opponents ? { teamA: [winner1, winner2], teamB: opponents as Team } : null;
}

/**
 * One winner staying (their partner rotated off): three more come from the
 * line, keeping any fixed pair whole, and the winner partners with a single.
 */
function oneWinnerStays({ staying, waiting, partners, players }: StayPlan): Matchup | null {
  const [winner] = staying;
  const newcomers = takeFromLine(waiting, 3, partners);
  if (!newcomers) return null;

  const isInPair = (id: PlayerId) => {
    const partner = partners.get(id);
    return partner != null && newcomers.includes(partner);
  };
  const options: Matchup[] = shuffle(newcomers)
    .filter((id) => !isInPair(id))
    .map((partner) => ({
      teamA: [winner, partner],
      teamB: newcomers.filter((id) => id !== partner) as Team,
    }));
  if (options.length === 0) return null;

  const wasPartner = partneredLastGame(players);
  const repeatedPartners = ({ teamA, teamB }: Matchup) =>
    (wasPartner(teamA[0], teamA[1]) ? 1 : 0) + (wasPartner(teamB[0], teamB[1]) ? 1 : 0);
  return pickRandom(lowestBy(options, repeatedPartners));
}
