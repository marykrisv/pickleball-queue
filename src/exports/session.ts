import type { AppState, ArchivedSession, SessionSummary } from '../types';
import { todayISO } from '../util';

/** The live session in the shape the exports want. */
export function liveStateAsSession(state: AppState): SessionSummary {
  return {
    name: state.sessionName,
    date: state.sessionDate,
    endedAt: null,
    players: state.players,
    history: state.history,
  };
}

/** An archived session in the shape the exports want. */
export function archivedAsSession(archived: ArchivedSession): SessionSummary {
  return {
    name: archived.name,
    date: archived.date,
    endedAt: archived.endedAt,
    players: archived.players,
    history: archived.history,
  };
}

/** How many players have played at least one game. */
export function playedCount(session: Pick<SessionSummary, 'players'>): number {
  return session.players.filter((player) => player.gamesPlayed > 0).length;
}

/** Total time spent in games, in milliseconds. */
export function totalPlayTimeMs(session: Pick<SessionSummary, 'history'>): number {
  return session.history.reduce((total, game) => total + (game.durationMs || 0), 0);
}

/** The games in the order they were played (history is kept newest first). */
export function gamesInOrder(session: Pick<SessionSummary, 'history'>) {
  return [...session.history].reverse();
}

/** "pickleball_Friday_Night_2026-12-09.csv" */
export function exportFilename(session: SessionSummary, extension: string): string {
  const name = (session.name || 'session').replace(/[^a-z0-9-_]+/gi, '_').slice(0, 40);
  return `pickleball_${name}_${session.date || todayISO()}.${extension}`;
}
