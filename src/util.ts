// Small general-purpose helpers.

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** Returns a shuffled copy. */
export function shuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/** The items with the lowest score (all of them, when several tie). */
export function lowestBy<T>(items: readonly T[], score: (item: T) => number): T[] {
  const scores = items.map(score);
  const lowest = Math.min(...scores);
  return items.filter((_, i) => scores[i] === lowest);
}

/** A copy of `items` with the item at `index` replaced. */
export function replaceAt<T>(items: readonly T[], index: number, item: T): T[] {
  return items.map((existing, i) => (i === index ? item : existing));
}

/** `items` without any of `excluded`. */
export function without<T>(items: readonly T[], excluded: readonly T[]): T[] {
  return items.filter((item) => !excluded.includes(item));
}

/** "05:07", or "1:05:07" once past an hour. */
export function formatDuration(ms: number | null | undefined): string {
  const totalSeconds = Math.floor(Math.max(0, ms ?? 0) / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

/** Local time of day, e.g. "09:41 AM". */
export function formatTimeOfDay(time: Date | string): string {
  return new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const todayISO = (): string => new Date().toISOString().slice(0, 10);

export const plural = (count: number, word: string): string => (count === 1 ? word : `${word}s`);
