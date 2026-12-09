// Recording the result of a finished game.

import type { ActiveCourt, GameRecord, Player, PlayerId, Team } from '../types';
import { playerName } from './players';

/** Players with the result of one game added to the stats of the four who played. */
export function applyResult(players: readonly Player[], winners: Team, losers: Team): Player[] {
  const partnerOf = (id: PlayerId, team: Team) => team.find((teammate) => teammate !== id) ?? null;

  return players.map((player) => {
    if (winners.includes(player.id)) {
      const streak = player.consecutiveWins + 1;
      return {
        ...player,
        lastPartner: partnerOf(player.id, winners),
        wins: player.wins + 1,
        gamesPlayed: player.gamesPlayed + 1,
        consecutiveWins: streak,
        bestStreak: Math.max(player.bestStreak, streak),
      };
    }
    if (losers.includes(player.id)) {
      return {
        ...player,
        lastPartner: partnerOf(player.id, losers),
        losses: player.losses + 1,
        gamesPlayed: player.gamesPlayed + 1,
        consecutiveWins: 0,
      };
    }
    return player;
  });
}

/** The history entry for a game that has just finished on `court`. */
export function gameRecord(
  court: ActiveCourt,
  players: readonly Player[],
  winners: Team,
  losers: Team,
  score: { winner: number; loser: number } | null = null
): GameRecord {
  const endTime = Date.now();
  return {
    court: court.id,
    winners: winners.map((id) => playerName(players, id)),
    losers: losers.map((id) => playerName(players, id)),
    winnerScore: score?.winner ?? null,
    loserScore: score?.loser ?? null,
    source: court.source,
    time: new Date(endTime),
    durationMs: court.startTime ? endTime - court.startTime : null,
  };
}
