// Adding, removing, resting and pairing players.

import { courtOf } from '../../game/courts';
import { autoFillCourts } from '../../game/fillCourts';
import { fixedPartners, keepPairsTogether } from '../../game/fixedPairs';
import { foldBracketsIntoWaiting, LINE_KEYS, removeFromLines } from '../../game/lines';
import { createPlayer, findPlayer } from '../../game/players';
import type { AppState, Lines, Player, PlayerId } from '../../types';
import { plural } from '../../util';
import type { ActionOf } from '../actions';
import { abandonGamesOf, toast, undoStackWith, withToast } from '../helpers';

export function addPlayer(state: AppState, { name }: ActionOf<'ADD_PLAYER'>): AppState {
  const trimmed = name.trim();
  if (!trimmed) return state;
  const taken = state.players.some((p) => p.name.toLowerCase() === trimmed.toLowerCase());
  if (taken) return withToast(state, `"${trimmed}" is already added`);

  const player = createPlayer(trimmed);
  return autoFillCourts({
    ...state,
    undoStack: undoStackWith(state, `add ${trimmed}`),
    players: [...state.players, player],
    waiting: [...state.waiting, player.id],
  });
}

/** Adds one player per line of text, skipping blank lines and names already taken. */
export function bulkAddPlayers(state: AppState, { text }: ActionOf<'BULK_ADD_PLAYERS'>): AppState {
  const names = text
    .split(/\r?\n/)
    .map((line) => line.trim())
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
    players: [...state.players, ...added],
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
      players: next.players
        .filter((p) => p.id !== id)
        .map((p) => (p.pairedWith === id ? { ...p, pairedWith: null } : p)),
    })
  );
}

/** Rests a player, or brings them back. A fixed pair rests and resumes together. */
export function togglePlayerRest(state: AppState, { id }: ActionOf<'TOGGLE_PLAYER_REST'>): AppState {
  const player = findPlayer(state.players, id);
  if (!player) return state;

  const partnerId = fixedPartners(state.players).get(id);
  const partner = partnerId != null ? findPlayer(state.players, partnerId) : undefined;
  const ids = partner ? [id, partner.id] : [id];
  const who = partner ? `${player.name} & ${partner.name}` : player.name;
  const verb = partner ? 'are' : 'is';

  return player.resting
    ? resume(state, ids, who, `${who} ${verb} back in the queue`)
    : rest(state, ids, who, `${who} ${verb} resting`);
}

function rest(state: AppState, ids: PlayerId[], who: string, message: string): AppState {
  const next = removeFromLines(abandonGamesOf(state, ids), ids);
  return autoFillCourts(
    foldBracketsIntoWaiting({
      ...next,
      undoStack: undoStackWith(state, `rest ${who}`),
      // A rest breaks a win streak.
      players: next.players.map((p) =>
        ids.includes(p.id) ? { ...p, resting: true, consecutiveWins: 0 } : p
      ),
      toast: toast(message),
    })
  );
}

function resume(state: AppState, ids: PlayerId[], who: string, message: string): AppState {
  const next = removeFromLines(state, ids);
  return autoFillCourts(
    foldBracketsIntoWaiting({
      ...next,
      undoStack: undoStackWith(state, `resume ${who}`),
      players: next.players.map((p) => (ids.includes(p.id) ? { ...p, resting: false } : p)),
      // They rejoin at the back of the line.
      waiting: [...next.waiting, ...ids],
      toast: toast(message),
    })
  );
}

/** Links two players as a fixed pair and stands them together in line. */
export function pairPlayers(state: AppState, { a, b }: ActionOf<'PAIR_PLAYERS'>): AppState {
  const playerA = findPlayer(state.players, a);
  const playerB = findPlayer(state.players, b);
  if (!playerA || !playerB || a === b) return state;

  const problem = whyCantPair(state, playerA, playerB);
  if (problem) return withToast(state, problem);

  const players = state.players.map((p) => {
    if (p.id === a) return { ...p, pairedWith: b };
    if (p.id === b) return { ...p, pairedWith: a };
    return p;
  });
  return autoFillCourts({
    ...state,
    ...standTogether(state, a, b, players),
    undoStack: undoStackWith(state, `pair ${playerA.name} & ${playerB.name}`),
    players,
    toast: toast(`${playerA.name} & ${playerB.name} will always play together`),
  });
}

/** The reason two players can't be paired right now, or null if they can. */
function whyCantPair(state: AppState, playerA: Player, playerB: Player): string | null {
  const partners = fixedPartners(state.players);
  const alreadyPaired = [playerA, playerB].find((p) => partners.has(p.id));
  if (alreadyPaired) return `${alreadyPaired.name} is already in a fixed pair`;

  if (playerA.resting !== playerB.resting) return 'Resume or rest both players before pairing them';

  // Mid-game they can only be paired if they're already partners on a court.
  const courtA = courtOf(state.courts, playerA.id);
  const courtB = courtOf(state.courts, playerB.id);
  if (courtA || courtB) {
    const areTeammates =
      courtA != null &&
      courtA === courtB &&
      [courtA.teamA, courtA.teamB].some(
        (team) => team.includes(playerA.id) && team.includes(playerB.id)
      );
    if (!areTeammates) return "Can't pair mid-game — wait until both are off the court";
  }
  return null;
}

/**
 * The lines with a newly linked pair standing together. If the two are in
 * different lines, the second player joins the first one's line.
 */
function standTogether(state: AppState, a: PlayerId, b: PlayerId, players: Player[]): Lines {
  const lines: Lines = {
    waiting: state.waiting,
    winnersQueue: state.winnersQueue,
    losersQueue: state.losersQueue,
  };
  const lineA = LINE_KEYS.find((key) => lines[key].includes(a));
  const lineB = LINE_KEYS.find((key) => lines[key].includes(b));
  if (lineA && lineB && lineA !== lineB) {
    lines[lineB] = lines[lineB].filter((id) => id !== b);
    lines[lineA] = [...lines[lineA], b];
  }

  const partners = fixedPartners(players);
  for (const key of LINE_KEYS) lines[key] = keepPairsTogether(lines[key], partners);
  return lines;
}

export function unpairPlayer(state: AppState, { id }: ActionOf<'UNPAIR_PLAYER'>): AppState {
  const player = findPlayer(state.players, id);
  const partnerId = fixedPartners(state.players).get(id);
  const partner = partnerId != null ? findPlayer(state.players, partnerId) : undefined;
  if (!player || !partner) return state;

  return {
    ...state,
    undoStack: undoStackWith(state, `unpair ${player.name} & ${partner.name}`),
    players: state.players.map((p) =>
      p.id === player.id || p.id === partner.id ? { ...p, pairedWith: null } : p
    ),
    toast: toast(`${player.name} & ${partner.name} are no longer a fixed pair`),
  };
}
