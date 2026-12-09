// jsPDF generates a real .pdf file and downloads it directly, which works in
// the browser and in a Tauri WebView (no print dialog needed).

import jsPDF from 'jspdf';
import autoTable, { type Color, type UserOptions } from 'jspdf-autotable';
import { computeLeaderboard, formatWinRate } from '../game/leaderboard';
import { formatScore } from '../game/scores';
import type { SessionSummary } from '../types';
import { formatDuration, formatTimeOfDay } from '../util';
import { exportFilename, gamesInOrder, playedCount, totalPlayTimeMs } from './session';

type Rgb = [number, number, number];

const GREEN: Rgb = [21, 128, 61];
const GRAY: Rgb = [113, 113, 122];
const DARK: Rgb = [24, 24, 27];
const PALE_GREEN: Rgb = [240, 253, 244];
const GREEN_BORDER: Rgb = [187, 247, 208];
const STRIPE: Rgb = [250, 250, 250];

const MARGIN = 40;
const STAT_BOX_GAP = 3;
const STAT_BOX_HEIGHT = 36;

/** jspdf-autotable records where the last table ended on the document. */
type DocWithTables = jsPDF & { lastAutoTable: { finalY: number } };

const TABLE_DEFAULTS: UserOptions = {
  margin: { left: MARGIN, right: MARGIN },
  headStyles: { fillColor: PALE_GREEN, textColor: GRAY as Color, fontStyle: 'bold', fontSize: 7 },
  alternateRowStyles: { fillColor: STRIPE },
};

export function buildPdf(session: SessionSummary): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });
  let y = MARGIN;

  // Title
  doc.setFontSize(18);
  doc.setTextColor(...GREEN);
  doc.setFont('helvetica', 'bold');
  doc.text(session.name || 'Pickleball Session', MARGIN, y);
  y += 20;

  // Subtitle
  const ended = session.endedAt ? `  ended ${new Date(session.endedAt).toLocaleDateString()}` : '';
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...GRAY);
  doc.text(session.date + ended, MARGIN, y);
  y += 22;

  drawStatBoxes(doc, y, [
    { label: 'Players', value: String(session.players.length) },
    { label: 'Played', value: String(playedCount(session)) },
    { label: 'Games', value: String(session.history.length) },
    { label: 'Play Time', value: formatDuration(totalPlayTimeMs(session)) },
  ]);
  y += 50;

  drawSectionHeading(doc, 'LEADERBOARD', y);
  autoTable(doc, {
    ...TABLE_DEFAULTS,
    startY: y + 6,
    head: [['#', 'Name', 'W', 'L', 'GP', 'Win%', 'Streak']],
    body: computeLeaderboard(session.players).map((row, i) => [
      String(i + 1),
      row.name,
      row.wins,
      row.losses,
      row.games,
      formatWinRate(row, '-'),
      row.bestStreak,
    ]),
    styles: { fontSize: 9, cellPadding: 4 },
    columnStyles: {
      0: { cellWidth: 28 },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
    },
  });

  if (session.history.length > 0) {
    y = (doc as DocWithTables).lastAutoTable.finalY + 16;
    drawSectionHeading(doc, 'GAME LOG', y);
    autoTable(doc, {
      ...TABLE_DEFAULTS,
      startY: y + 6,
      head: [['#', 'Court', 'Winners', 'Losers', 'Score', 'Time', 'Duration']],
      body: gamesInOrder(session).map((game, i) => [
        i + 1,
        `Court ${game.court}`,
        game.winners.join(' & '),
        game.losers.join(' & '),
        formatScore(game, '-') || '-',
        formatTimeOfDay(game.time),
        game.durationMs != null ? formatDuration(game.durationMs) : '-',
      ]),
      styles: { fontSize: 8.5, cellPadding: 3.5 },
      columnStyles: {
        0: { cellWidth: 24, halign: 'right' },
        1: { cellWidth: 46 },
        4: { cellWidth: 44, halign: 'center' },
        5: { cellWidth: 42 },
        6: { cellWidth: 52, halign: 'right' },
      },
      // Winners in bold green.
      didParseCell: ({ section, column, cell }) => {
        if (section === 'body' && column.index === 2) {
          cell.styles.textColor = GREEN;
          cell.styles.fontStyle = 'bold';
        }
      },
    });
  }
  return doc;
}

function drawStatBoxes(doc: jsPDF, y: number, stats: { label: string; value: string }[]): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const gaps = STAT_BOX_GAP * (stats.length - 1);
  const boxWidth = (pageWidth - MARGIN * 2 - gaps) / stats.length;
  stats.forEach((stat, i) => {
    const x = MARGIN + i * (boxWidth + STAT_BOX_GAP);
    doc.setFillColor(...PALE_GREEN);
    doc.setDrawColor(...GREEN_BORDER);
    doc.roundedRect(x, y, boxWidth, STAT_BOX_HEIGHT, 4, 4, 'FD');
    doc.setFontSize(7);
    doc.setTextColor(...GRAY);
    doc.setFont('helvetica', 'bold');
    doc.text(stat.label.toUpperCase(), x + 8, y + 12);
    doc.setFontSize(14);
    doc.setTextColor(...GREEN);
    doc.text(stat.value, x + 8, y + 28);
  });
}

function drawSectionHeading(doc: jsPDF, text: string, y: number): void {
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...DARK);
  doc.text(text, MARGIN, y);
}

export function exportPdf(session: SessionSummary, onResult?: (message: string) => void): void {
  try {
    buildPdf(session).save(exportFilename(session, 'pdf'));
    onResult?.('PDF downloaded');
  } catch (error) {
    // Details go to the console; the user just needs to know it didn't work.
    console.error('PDF export failed:', error);
    onResult?.('PDF export failed');
  }
}
