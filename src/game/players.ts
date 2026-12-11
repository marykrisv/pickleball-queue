import type { Player, PlayerId } from '../types';
import { uid } from '../util';

/** A game needs four, so play can't start with fewer. */
export const MIN_PLAYERS_TO_START = 4;

/** What every player starts with, apart from their id and name. */
const STARTING_STATS: Omit<Player, 'id' | 'name'> = {
  wins: 0,
  losses: 0,
  gamesPlayed: 0,
  consecutiveWins: 0,
  bestStreak: 0,
  lastPartner: null,
  resting: false,
  sitOuts: 0,
  sitOutStreak: 0,
  sitOutCredit: 0,
  pairedWith: null,
};

/** Longer names are cut to this, so one name can't push a list or a court out of shape. */
export const MAX_NAME_LENGTH = 30;

/** A typed name tidied up: outer spaces dropped, runs of spaces or tabs made one, cut to length. */
export function tidyName(typed: string): string {
  return typed.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME_LENGTH).trim();
}

export function createPlayer(name: string): Player {
  return { id: uid(), name, ...STARTING_STATS };
}

/** A saved player with anything missing (older versions saved less) filled in. */
export function restorePlayer(saved: Player): Player {
  const known = Object.fromEntries(Object.entries(saved).filter(([, value]) => value != null));
  return { ...STARTING_STATS, ...(known as Player) };
}

/**
 * The players with `ids` put level with everyone else for sitting out: each is
 * treated as having sat out as often as the active player who has sat out
 * least. Used when someone joins a session that is under way or comes back
 * from a rest, so the queue doesn't make them sit out to catch up.
 */
export function levelSitOuts(players: readonly Player[], ids: readonly PlayerId[]): Player[] {
  const others = players.filter((p) => !ids.includes(p.id) && !p.resting);
  if (others.length === 0) return [...players];
  const fewest = Math.min(...others.map(sitOutsForTurn));
  return players.map((p) =>
    ids.includes(p.id) && sitOutsForTurn(p) < fewest
      ? { ...p, sitOutCredit: fewest - p.sitOuts, sitOutStreak: 0 }
      : p
  );
}

/** A player's sit-outs for deciding whose turn it is to sit out. */
export function sitOutsForTurn(player: Player): number {
  return player.sitOuts + player.sitOutCredit;
}

export function findPlayer(players: readonly Player[], id: PlayerId): Player | undefined {
  return players.find((player) => player.id === id);
}

/** The player's name, or "?" if they are no longer in the session. */
export function playerName(players: readonly Player[], id: PlayerId): string {
  return findPlayer(players, id)?.name || '?';
}

/** Returns a check for whether two players were partners in either one's last game. */
export function partneredLastGame(
  players: readonly Player[]
): (a: PlayerId, b: PlayerId) => boolean {
  const lastPartnerOf = new Map(players.map((player) => [player.id, player.lastPartner]));
  return (a, b) => lastPartnerOf.get(a) === b || lastPartnerOf.get(b) === a;
}
