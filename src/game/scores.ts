import type { GameRecord, TeamSide } from '../types';

export const MAX_SCORE = 99;

/** True for a whole number from 0 to MAX_SCORE. */
export function isScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_SCORE;
}

/** Parses a typed score. Returns null if the text is blank or isn't a valid score. */
export function parseScore(text: string): number | null {
  const raw = text.trim();
  if (!/^\d{1,2}$/.test(raw)) return null;
  const score = Number(raw);
  return score <= MAX_SCORE ? score : null;
}

/** True when a finished game has a recorded score. */
export function hasScore(
  game: GameRecord
): game is GameRecord & { winnerScore: number; loserScore: number } {
  return game.winnerScore != null && game.loserScore != null;
}

/** "11–7" for a finished game, or '' when no score was recorded. */
export function formatScore(game: GameRecord, separator = '–'): string {
  return hasScore(game) ? `${game.winnerScore}${separator}${game.loserScore}` : '';
}

/** What the two typed scores on a court add up to. */
export interface ScoreEntry {
  /** The winning team once both scores are valid; null until then. */
  winner: TeamSide | null;
  scoreA: number | null;
  scoreB: number | null;
  /** What to tell the person typing. */
  hint: string;
  /** True when the hint describes a mistake rather than the next step. */
  problem: boolean;
}

/** Works out the result from the two typed scores. The higher score wins. */
export function readScoreEntry(textA: string, textB: string): ScoreEntry {
  const scoreA = parseScore(textA);
  const scoreB = parseScore(textB);
  const entry = (hint: string, problem = false, winner: TeamSide | null = null): ScoreEntry => ({
    winner,
    scoreA,
    scoreB,
    hint,
    problem,
  });

  const blankA = textA.trim() === '';
  const blankB = textB.trim() === '';
  if (blankA && blankB) return entry('Enter both scores to finish the game.');
  if (blankA || blankB) return entry("Enter the other team's score too.");
  if (scoreA == null || scoreB == null) {
    return entry(`Scores must be whole numbers from 0 to ${MAX_SCORE}.`, true);
  }
  if (scoreA === scoreB) return entry("Scores can't be tied — one team has to win.", true);

  const winner = scoreA > scoreB ? 'A' : 'B';
  const result = `${Math.max(scoreA, scoreB)}–${Math.min(scoreA, scoreB)}`;
  return entry(`Team ${winner} wins ${result}.`, false, winner);
}
