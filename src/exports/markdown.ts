import { computeLeaderboard, formatWinRate } from '../game/leaderboard';
import { formatScore, hasScore } from '../game/scores';
import type { SessionSummary } from '../types';
import { formatDuration, formatTimeOfDay } from '../util';
import { downloadFile } from './download';
import { exportFilename, gamesInOrder, playedCount, totalPlayTimeMs } from './session';

export function buildMarkdown(session: SessionSummary): string {
  const lines = [
    `# ${session.name || 'Pickleball Session'}`,
    '',
    `**Date:** ${session.date}  `,
    `**Players:** ${session.players.length} (${playedCount(session)} played)  `,
    `**Games:** ${session.history.length}  `,
    `**Total Play Time:** ${formatDuration(totalPlayTimeMs(session))}`,
    '',
    '## Leaderboard',
    '',
    '| # | Name | W | L | GP | Win% | Best Streak |',
    '|---|------|---|---|----|------|-------------|',
    ...computeLeaderboard(session.players).map(
      (row, i) =>
        `| ${i + 1} | ${row.name} | ${row.wins} | ${row.losses} | ${row.games} | ${formatWinRate(row)} | ${row.bestStreak} |`
    ),
  ];

  if (session.history.length > 0) {
    lines.push('', '## Game Log', '');
    gamesInOrder(session).forEach((game, i) => {
      const duration = game.durationMs != null ? ` (${formatDuration(game.durationMs)})` : '';
      const score = hasScore(game) ? ` ${formatScore(game)}` : '';
      const result = `${game.winners.join(' & ')} def. ${game.losers.join(' & ')}${score}`;
      lines.push(
        `${i + 1}. **Court ${game.court}**${duration} — ${result} _(${formatTimeOfDay(game.time)})_`
      );
    });
  }
  return lines.join('\n');
}

/** Copies the session as Markdown, or downloads it if the clipboard isn't available. */
export async function exportMarkdown(
  session: SessionSummary,
  onResult?: (message: string) => void
): Promise<void> {
  const markdown = buildMarkdown(session);
  try {
    await navigator.clipboard.writeText(markdown);
    onResult?.('Markdown copied to clipboard');
  } catch {
    downloadFile(exportFilename(session, 'md'), markdown, 'text/markdown');
    onResult?.('Markdown downloaded (clipboard unavailable)');
  }
}
