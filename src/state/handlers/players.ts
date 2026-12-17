// Adding, removing, resting and pairing players.

import { courtOf } from '../../game/courts';
import { autoFillCourts } from '../../game/fillCourts';
import { fixedPartners } from '../../game/fixedPairs';
import { foldBracketsIntoWaiting, removeFromLines, reunitePairs } from '../../game/lines';
import { pairsTogetherInGroups } from '../../game/lineUp';
import { createPlayer, findPlayer, levelSitOuts, tidyName } from '../../game/players';
import type { AppState, Player, PlayerId } from '../../types';
import { plural } from '../../util';
import type { ActionOf } from '../actions';
import { abandonGamesOf, toast, undoStackWith, withToast } from '../helpers';

export function addPlayer(state: AppState, { name }: ActionOf<'ADD_PLAYER'>): AppState {
  const trimmed = tidyName(name);
  if (!trimmed) return state;
  const taken = state.players.some((p) => p.name.toLowerCase() === trimmed.toLowerCase());
  if (taken) return withToast(state, `"${trimmed}" is already added`);

  const player = createPlayer(trimmed);
  return autoFillCourts({
    ...state,
    undoStack: undoStackWith(state, `add ${trimmed}`),
    players: levelSitOuts([...state.players, player], [player.id]),
    waiting: [...state.waiting, player.id],
  });
}

/** Adds one player per line of text, skipping blank lines and names already taken. */
export function bulkAddPlayers(state: AppState, { text }: ActionOf<'BULK_ADD_PLAYERS'>): AppState {
  const names = text
    .split(/\r?\n/)
    .map(tidyName)
    .filter(Boolean);

  const taken = new Set(state.players.map((p) => p.name.toLowerCase()));
  const added: Player[] = [];
  for (const name of names) {
    if (taken.has(name.toLowerCase())) continue;
    taken.add(name.toLowerCase());
    added.push(createPlayer(name));
  }
  if (added.length === 0) return state;

  return autoFillCourts({
    ...state,
    undoStack: undoStackWith(state, `bulk add ${added.length} players`),
    players: levelSitOuts(
      [...state.players, ...added],
      added.map((p) => p.id)
    ),
    waiting: [...state.waiting, ...added.map((p) => p.id)],
    toast: toast(`Added ${added.length} ${plural(added.length, 'player')}`),
  });
}

/**
 * Removes a player. If they were mid-game the game is abandoned, and their
 * fixed partner, if any, goes back to being a single.
 */
export function removePlayer(state: AppState, { id }: ActionOf<'REMOVE_PLAYER'>): AppState {
  const name = findPlayer(state.players, id)?.name ?? 'player';
  const next = removeFromLines(abandonGamesOf(state, [id]), [id]);
  return autoFillCourts(
    foldBracketsIntoWaiting({
      ...next,
      undoStack: undoStackWith(state, `remove ${name}`),
      players: unlinked(next.players, id).filter((p) => p.id !== id),
    })
  );
}

/**
 * Rests a player, or brings them back. Sitting out ends their fixed pair, so
 * the partner carries on playing as a single.
 */
export function togglePlayerRest(state: AppState, { id }: ActionOf<'TOGGLE_PLAYER_REST'>): AppState {
  const player = findPlayer(state.players, id);
  if (!player) return state;
  return player.resting ? resume(state, player) : rest(state, player);
}

function rest(state: AppState, player: Player): AppState {
  const partnerId = fixedPartners(state.players).get(player.id);
  const partner = partnerId != null ? findPlayer(state.players, partnerId) : undefined;

  const unpaired = { ...state, players: unlinked(state.players, player.id) };
  const next = removeFromLines(abandonGamesOf(unpaired, [player.id]), [player.id]);
  return autoFillCourts(
    foldBracketsIntoWaiting({
      ...next,
      undoStack: undoStackWith(state, `rest ${player.name}`),
      // A rest breaks a win streak.
      players: next.players.map((p) =>
        p.id === player.id ? { ...p, resting: true, consecutiveWins: 0 } : p
      ),
      toast: toast(
        partner
          ? `${player.name} is resting — no longer paired with ${partner.name}`
          : `${player.name} is resting`
      ),
    })
  );
}

function resume(state: AppState, player: Player): AppState {
  const next = removeFromLines(state, [player.id]);
  return autoFillCourts(
    foldBracketsIntoWaiting({
      ...next,
      undoStack: undoStackWith(state, `resume ${player.name}`),
      // A resting player is never in a pair; this clears one left by an older saved session.
      players: levelSitOuts(
        unlinked(next.players, player.id).map((p) =>
          p.id === player.id ? { ...p, resting: false } : p
        ),
        [player.id]
      ),
      // They rejoin at the back of the line.
      waiting: [...next.waiting, player.id],
      toast: toast(
        `${player.name} is back ${state.queueType === 'lineUp' ? 'on the waitlist' : 'in the queue'}`
      ),
    })
  );
}

/** The players with any fixed pair that includes `id` dissolved. */
function unlinked(players: readonly Player[], id: PlayerId): Player[] {
  return players.map((p) => (p.id === id || p.pairedWith === id ? { ...p, pairedWith: null } : p));
}

/**
 * Links two players as a fixed pair. If they are standing in line they move
 * together straight away; if either is mid-game apart from the other, the game
 * carries on and they join up as they come off the court.
 */
export function pairPlayers(state: AppState, { a, b }: ActionOf<'PAIR_PLAYERS'>): AppState {
  const playerA = findPlayer(state.players, a);
  const playerB = findPlayer(state.players, b);
  if (!playerA || !playerB || a === b) return state;

  const problem = whyCantPair(state, playerA, playerB);
  if (problem) return withToast(state, problem);

  const names = `${playerA.name} & ${playerB.name}`;
  const paired: AppState = {
    ...state,
    undoStack: undoStackWith(state, `pair ${names}`),
    players: state.players.map((p) => {
      if (p.id === a) return { ...p, pairedWith: b };
      if (p.id === b) return { ...p, pairedWith: a };
      return p;
    }),
    toast: toast(
      apartMidGame(state, a, b)
        ? `${names} will play together from their next game`
        : `${names} will always play together`
    ),
  };
  // If the two are in different lines, the second joins the first one's line.
  return autoFillCourts(pairsTogetherInGroups(reunitePairs(paired, [b])));
}

/** The reason two players can't be paired right now, or null if they can. */
function whyCantPair(state: AppState, playerA: Player, playerB: Player): string | null {
  const partners = fixedPartners(state.players);
  const alreadyPaired = [playerA, playerB].find((p) => partners.has(p.id));
  if (alreadyPaired) return `${alreadyPaired.name} is already in a fixed pair`;

  const resting = [playerA, playerB].find((p) => p.resting);
  if (resting) return `Resume ${resting.name} before pairing them`;
  return null;
}

/** True when at least one of the two is in a game and they aren't teammates in it. */
function apartMidGame(state: AppState, a: PlayerId, b: PlayerId): boolean {
  const court = courtOf(state.courts, a) ?? courtOf(state.courts, b);
  if (!court) return false;
  return ![court.teamA, court.teamB].some((team) => team.includes(a) && team.includes(b));
}

/** Unlinks a fixed pair. Either may have been waiting in line for the other, so courts refill. */
export function unpairPlayer(state: AppState, { id }: ActionOf<'UNPAIR_PLAYER'>): AppState {
  const player = findPlayer(state.players, id);
  const partnerId = fixedPartners(state.players).get(id);
  const partner = partnerId != null ? findPlayer(state.players, partnerId) : undefined;
  if (!player || !partner) return state;

  return autoFillCourts({
    ...state,
    undoStack: undoStackWith(state, `unpair ${player.name} & ${partner.name}`),
    players: unlinked(state.players, player.id),
    toast: toast(`${player.name} & ${partner.name} are no longer a fixed pair`),
  });
}
