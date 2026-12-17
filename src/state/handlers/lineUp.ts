// Line-up mode: starting a group, joining one side of it, swapping places and
// stepping out.

import { courtOf } from '../../game/courts';
import { autoFillCourts } from '../../game/fillCourts';
import { fixedPartners } from '../../game/fixedPairs';
import { removeFromLines } from '../../game/lines';
import {
  groupOf,
  groupPlayers,
  isFull,
  movingTogether,
  roomOn,
  SIDES,
  sideOf,
  sidePlayers,
  splitPair,
  withSide,
} from '../../game/lineUp';
import { findPlayer, playerName } from '../../game/players';
import type { AppState, LineUpGroup, PlayerId, TeamSide } from '../../types';
import { uid } from '../../util';
import type { ActionOf } from '../actions';
import { undoStackWith, withToast } from '../helpers';

/**
 * The player lines up, starting a new group at the back of the line. A fixed
 * partner standing with them comes too.
 */
export function lineUp(state: AppState, { id }: ActionOf<'LINE_UP'>): AppState {
  const problem = whyCantLineUp(state, id);
  if (problem) return problem === SILENT ? state : withToast(state, problem);

  const movers = movingTogether(state, id);
  const next = removeFromLines(state, movers);
  return autoFillCourts({
    ...next,
    undoStack: undoStackWith(state, `line up ${playerName(state.players, id)}`),
    groups: [...next.groups, { id: uid(), teamA: movers, teamB: [] }],
  });
}

/**
 * The player joins a group that is already lined up. With a side they go on
 * that side — as a partner to whoever is there, against the other side;
 * without one they take the first side with room. Someone already in the
 * group changes sides. A fixed partner standing with them comes too.
 */
export function joinGroup(state: AppState, { id, groupId, side }: ActionOf<'JOIN_GROUP'>): AppState {
  const problem = whyCantLineUp(state, id);
  if (problem) return problem === SILENT ? state : withToast(state, problem);

  const group = state.groups.find((g) => g.id === groupId);
  if (!group) return state;
  const name = (player: PlayerId) => playerName(state.players, player);

  const from = sideOf(group, id);
  // Already in this group: nothing to do unless they are changing sides.
  if (from != null && (side == null || side === from)) return state;
  if (from == null && isFull(group)) return withToast(state, 'That line already has four players');

  const movers = movingTogether(state, id);
  const to = side ?? sideToJoin(state, group, id, movers.length);
  const room = roomOn(group, to);
  if (room < movers.length) {
    if (movers.length > 1) {
      const where = side == null ? 'no side of that line has' : "that side doesn't have";
      return withToast(
        state,
        `${name(movers[0])} and ${name(movers[1])} are a fixed pair — ${where} room for both`
      );
    }
    return withToast(state, 'That side already has two players');
  }

  // Someone changing sides stays in the group, which may hold only them.
  // Anyone else comes off the waitlist or out of another group first, which
  // may empty the group they came from but never this one.
  const next = from != null ? state : removeFromLines(state, movers);
  const groups = next.groups.map((g) => {
    if (g.id !== groupId) return g;
    const left =
      from != null ? withSide(g, from, sidePlayers(g, from).filter((p) => !movers.includes(p))) : g;
    return withSide(left, to, [...sidePlayers(left, to), ...movers]);
  });
  // Their partner is already in this group, on the other side.
  const split = splitPair(groups.find((g) => g.id === groupId)!, fixedPartners(state.players));
  if (split) return withToast(state, pairStaysTogether(state, id, split));

  const others = groupPlayers(group).filter((player) => !movers.includes(player));
  const label = from != null ? `move ${name(id)} to the other side` : `${name(id)} joins ${name(others[0])}`;
  return autoFillCourts({ ...next, undoStack: undoStackWith(state, label), groups });
}

/**
 * Two lined-up players trade places: sides of one group, or one group for
 * another. A fixed pair can't be parted this way.
 */
export function swapInLine(state: AppState, { a, b }: ActionOf<'SWAP_IN_LINE'>): AppState {
  if (state.queueType !== 'lineUp' || a === b) return state;
  const groupA = groupOf(state.groups, a);
  const groupB = groupOf(state.groups, b);
  if (!groupA || !groupB) return state;

  const name = (id: PlayerId) => playerName(state.players, id);
  if (groupA !== groupB) {
    // Trading lines would leave a pair in two different lines.
    const pair = [a, b].map((id) => movingTogether(state, id)).find((unit) => unit.length > 1);
    if (pair) {
      return withToast(
        state,
        `${name(pair[0])} and ${name(pair[1])} are a fixed pair — unpair them to move one without the other`
      );
    }
  }

  const trade = (id: PlayerId) => (id === a ? b : id === b ? a : id);
  const groups = state.groups.map((g) => ({ ...g, teamA: g.teamA.map(trade), teamB: g.teamB.map(trade) }));
  const partners = fixedPartners(state.players);
  for (const group of groups) {
    const split = splitPair(group, partners);
    if (split) return withToast(state, pairStaysTogether(state, split.includes(a) ? a : b, split));
  }
  return autoFillCourts({
    ...state,
    undoStack: undoStackWith(state, `swap ${name(a)} and ${name(b)}`),
    groups,
  });
}

/**
 * The player steps out of their group and goes back to the waitlist. A fixed
 * partner in the same group steps out with them.
 */
export function leaveGroup(state: AppState, { id }: ActionOf<'LEAVE_GROUP'>): AppState {
  if (!groupOf(state.groups, id)) return state;
  const movers = movingTogether(state, id);
  const names = movers.map((mover) => playerName(state.players, mover));
  const next = removeFromLines(state, movers);
  return autoFillCourts({
    ...next,
    undoStack: undoStackWith(state, `${names.join(' & ')} ${movers.length > 1 ? 'step' : 'steps'} out`),
    waiting: [...next.waiting, ...movers],
  });
}

/** Marks a request that is simply ignored, with nothing to tell the user. */
const SILENT = '';

/** Why the player can't line up right now: a message, SILENT to ignore, or null if they can. */
function whyCantLineUp(state: AppState, id: PlayerId): string | null {
  if (state.queueType !== 'lineUp') return SILENT;
  const player = findPlayer(state.players, id);
  if (!player) return SILENT;
  if (player.resting) return `Resume ${player.name} before lining them up`;
  if (courtOf(state.courts, id)) return `${player.name} is in a game — they can line up when it ends`;
  return null;
}

/** The message when a move would put a fixed pair on opposite sides; the mover is named first. */
function pairStaysTogether(state: AppState, mover: PlayerId, pair: readonly PlayerId[]): string {
  const name = (id: PlayerId) => playerName(state.players, id);
  const [first, second] = pair[0] === mover ? pair : [pair[1], pair[0]];
  return `${name(first)} and ${name(second)} are a fixed pair — they play on the same side`;
}

/**
 * The side a player joins when none was chosen: their fixed partner's side if
 * the partner is already in the group, and otherwise the first side with room
 * for everyone who is moving.
 */
function sideToJoin(state: AppState, group: LineUpGroup, id: PlayerId, count: number): TeamSide {
  const partner = fixedPartners(state.players).get(id);
  const partnerSide = partner != null ? sideOf(group, partner) : null;
  if (partnerSide != null && count === 1 && roomOn(group, partnerSide) > 0) return partnerSide;
  return SIDES.find((side) => roomOn(group, side) >= count) ?? SIDES.find((side) => roomOn(group, side) > 0) ?? 'A';
}
