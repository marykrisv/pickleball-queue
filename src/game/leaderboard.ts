import type { Player, PlayerId } from '../types';

export interface LeaderboardRow {
  id: PlayerId;
  name: string;
  wins: number;
  losses: number;
  games: number;
  /** Wins as a fraction of games played, 0 to 1. */
  winRate: number;
  bestStreak: number;
  /** Round robin rounds sat out. */
  sitOuts: number;
}

/** Players ranked by wins, then win rate, then games played, then name. */
export function computeLeaderboard(players: readonly Player[]): LeaderboardRow[] {
  return players
    .map((player) => {
      const games = player.gamesPlayed || 0;
      return {
        id: player.id,
        name: player.name,
        wins: player.wins || 0,
        losses: player.losses || 0,
        games,
        winRate: games > 0 ? player.wins / games : 0,
        bestStreak: player.bestStreak || 0,
        sitOuts: player.sitOuts || 0,
      };
    })
    .sort(
      (a, b) =>
        b.wins - a.wins ||
        b.winRate - a.winRate ||
        b.games - a.games ||
        a.name.localeCompare(b.name)
    );
}

/** "67%", or `none` for someone who hasn't played. */
export function formatWinRate(row: LeaderboardRow, none = '—', decimals = 0): string {
  return row.games > 0 ? `${(row.winRate * 100).toFixed(decimals)}%` : none;
}
