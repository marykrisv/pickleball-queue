import { computeLeaderboard, formatWinRate } from '../game/leaderboard';
import { hasScore } from '../game/scores';
import type { SessionSummary } from '../types';
import { formatDuration } from '../util';
import { downloadFile } from './download';
import { exportFilename, gamesInOrder } from './session';

type Cell = string | number;

function csvCell(value: Cell): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const csvRow = (cells: Cell[]) => cells.map(csvCell).join(',');

export function buildCsv(session: SessionSummary): string {
  const leaderboard = computeLeaderboard(session.players).map((row, i) => [
    i + 1,
    row.name,
    row.wins,
    row.losses,
    row.games,
    formatWinRate(row, '', 1),
    row.bestStreak,
  ]);

  // Scores go in two numeric columns: a single "11-7" cell is read as a date by spreadsheets.
  const games = gamesInOrder(session).map((game, i) => [
    i + 1,
    new Date(game.time).toLocaleString(),
    game.court,
    game.source || '',
    game.durationMs != null ? formatDuration(game.durationMs) : '',
    game.winners.join(' & '),
    game.losers.join(' & '),
    hasScore(game) ? game.winnerScore : '',
    hasScore(game) ? game.loserScore : '',
  ]);

  return [
    csvRow(['Session', session.name, 'Date', session.date]),
    csvRow(['Players', session.players.length, 'Games', session.history.length]),
    '',
    csvRow(['Rank', 'Name', 'Wins', 'Losses', 'Games', 'Win Rate', 'Best Streak']),
    ...leaderboard.map(csvRow),
    '',
    csvRow(['Game Log']),
    csvRow(['#', 'Time', 'Court', 'Source', 'Duration', 'Winners', 'Losers', 'Winner Score', 'Loser Score']),
    ...games.map(csvRow),
  ].join('\n');
}

export function exportCsv(session: SessionSummary): void {
  downloadFile(exportFilename(session, 'csv'), buildCsv(session), 'text/csv');
}
