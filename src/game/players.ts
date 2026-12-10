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
  pairedWith: null,
};

export function createPlayer(name: string): Player {
  return { id: uid(), name, ...STARTING_STATS };
}

/** A saved player with anything missing (older versions saved less) filled in. */
export function restorePlayer(saved: Player): Player {
  const known = Object.fromEntries(Object.entries(saved).filter(([, value]) => value != null));
  return { ...STARTING_STATS, ...(known as Player) };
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
