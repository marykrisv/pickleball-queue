import { computeLeaderboard } from '../game/leaderboard';
import { hasScore } from '../game/scores';
import type { SessionSummary } from '../types';
import { downloadFile } from './download';
import { exportFilename, gamesInOrder, playedCount, totalPlayTimeMs } from './session';

export function buildJson(session: SessionSummary): string {
  const data = {
    sessionName: session.name,
    sessionDate: session.date,
    endedAt: session.endedAt || null,
    exportedAt: new Date().toISOString(),
    summary: {
      totalPlayers: session.players.length,
      playedAtLeastOnce: playedCount(session),
      totalGames: session.history.length,
      totalPlayTimeMs: totalPlayTimeMs(session),
    },
    leaderboard: computeLeaderboard(session.players).map((row, i) => ({ rank: i + 1, ...row })),
    games: gamesInOrder(session).map((game, i) => ({
      index: i + 1,
      court: game.court,
      source: game.source,
      time: new Date(game.time).toISOString(),
      durationMs: game.durationMs,
      winners: game.winners,
      losers: game.losers,
      winnerScore: hasScore(game) ? game.winnerScore : null,
      loserScore: hasScore(game) ? game.loserScore : null,
    })),
  };
  return JSON.stringify(data, null, 2);
}

export function exportJson(session: SessionSummary): void {
  downloadFile(exportFilename(session, 'json'), buildJson(session), 'application/json');
}
