// Splitting four players into two teams.

import type { Matchup, Player, PlayerId } from '../types';
import { lowestBy, pickRandom } from '../util';
import { fixedPartners, type Partners } from './fixedPairs';
import { partneredLastGame } from './players';

/**
 * The ways to split four players into two teams that keep every fixed pair
 * among them on the same team.
 */
export function possibleMatchups(four: readonly PlayerId[], partners: Partners): Matchup[] {
  const [a, b, c, d] = four;
  const all: Matchup[] = [
    { teamA: [a, b], teamB: [c, d] },
    { teamA: [a, c], teamB: [b, d] },
    { teamA: [a, d], teamB: [b, c] },
  ];
  const keepsPairsTogether = ({ teamA }: Matchup) =>
    four.every((id) => {
      const partner = partners.get(id);
      if (partner == null || !four.includes(partner)) return true;
      return teamA.includes(id) === teamA.includes(partner);
    });
  const valid = all.filter(keepsPairsTogether);
  return valid.length > 0 ? valid : all;
}

/**
 * Splits four players into teams, avoiding a repeat of anyone's last partner
 * where possible. Fixed pairs always stay on the same team.
 */
export function freshMatchup(four: readonly PlayerId[], players: readonly Player[]): Matchup {
  const wasPartner = partneredLastGame(players);
  const repeatedPartners = ({ teamA, teamB }: Matchup) =>
    (wasPartner(teamA[0], teamA[1]) ? 1 : 0) + (wasPartner(teamB[0], teamB[1]) ? 1 : 0);
  return pickRandom(lowestBy(possibleMatchups(four, fixedPartners(players)), repeatedPartners));
}
