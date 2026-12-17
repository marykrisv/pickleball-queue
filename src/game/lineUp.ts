// Line up by name: everyone starts on the waitlist. A player lines up to start
// a group, and anyone who wants to play with them joins that group — on their
// side as a partner, or on the other side to play against them. A group of
// four goes on the next free court; after the game all four go back to the
// waitlist.

import type { AppState, LineUpGroup, Matchup, PlayerId, TeamSide } from '../types';
import { replaceAt } from '../util';
import { isPlaying, startGame } from './courts';
import { fixedPartners, keepPairsTogether, type Partners } from './fixedPairs';
import { possibleMatchups } from './teams';

/** Players on each side of a group. */
export const SIDE_SIZE = 2;
/** A group is a game's worth of players. */
export const GROUP_SIZE = 2 * SIDE_SIZE;
export const SIDES: readonly TeamSide[] = ['A', 'B'];

/** Everyone in the group: one side, then the other. */
export function groupPlayers(group: LineUpGroup): PlayerId[] {
  return [...group.teamA, ...group.teamB];
}

export function sidePlayers(group: LineUpGroup, side: TeamSide): PlayerId[] {
  return side === 'A' ? group.teamA : group.teamB;
}

export function withSide(group: LineUpGroup, side: TeamSide, players: PlayerId[]): LineUpGroup {
  return side === 'A' ? { ...group, teamA: players } : { ...group, teamB: players };
}

/** Which side of the group the player is on, if they are in it. */
export function sideOf(group: LineUpGroup, id: PlayerId): TeamSide | null {
  if (group.teamA.includes(id)) return 'A';
  return group.teamB.includes(id) ? 'B' : null;
}

export const otherSide = (side: TeamSide): TeamSide => (side === 'A' ? 'B' : 'A');

/** How many more players the side can take. */
export function roomOn(group: LineUpGroup, side: TeamSide): number {
  return SIDE_SIZE - sidePlayers(group, side).length;
}

export function groupSize(group: LineUpGroup): number {
  return group.teamA.length + group.teamB.length;
}

export function isFull(group: LineUpGroup): boolean {
  return groupSize(group) >= GROUP_SIZE;
}

export function playersInGroups(groups: readonly LineUpGroup[]): PlayerId[] {
  return groups.flatMap(groupPlayers);
}

/** The group a player has lined up in, if any. */
export function groupOf(groups: readonly LineUpGroup[], id: PlayerId): LineUpGroup | undefined {
  return groups.find((group) => sideOf(group, id) != null);
}

/** The groups with the given players taken out; a group left with nobody is dropped. */
export function withoutFromGroups(
  groups: readonly LineUpGroup[],
  ids: readonly PlayerId[]
): LineUpGroup[] {
  if (!playersInGroups(groups).some((id) => ids.includes(id))) return [...groups];
  const rest = (side: readonly PlayerId[]) => side.filter((id) => !ids.includes(id));
  return groups
    .map((group) => ({ ...group, teamA: rest(group.teamA), teamB: rest(group.teamB) }))
    .filter((group) => groupSize(group) > 0);
}

/**
 * Who moves when the player does: a fixed pair standing together — both on
 * the waitlist, or both in one group — move as one. A partner who is playing,
 * resting or lined up somewhere else is left where they are.
 */
export function movingTogether(state: AppState, id: PlayerId): PlayerId[] {
  const partner = fixedPartners(state.players).get(id);
  if (partner == null) return [id];
  const group = groupOf(state.groups, id);
  const together = group ? sideOf(group, partner) != null : state.waiting.includes(partner);
  return together ? [id, partner] : [id];
}

/** A fixed pair who are both in the group but on opposite sides, if there is one. */
export function splitPair(group: LineUpGroup, partners: Partners): [PlayerId, PlayerId] | null {
  for (const id of group.teamA) {
    const partner = partners.get(id);
    if (partner != null && group.teamB.includes(partner)) return [id, partner];
  }
  return null;
}

/**
 * The group with every fixed pair in it on one side. Two players can be made
 * a pair after lining up on opposite sides; one of them then crosses over to
 * join the other, changing places with whoever is in the way.
 */
export function withPairsTogether(group: LineUpGroup, partners: Partners): LineUpGroup {
  const split = splitPair(group, partners);
  if (!split) return group;
  const [onA, onB] = split;
  if (roomOn(group, 'A') > 0) return moveToSide(group, onB, 'A');
  if (roomOn(group, 'B') > 0) return moveToSide(group, onA, 'B');
  // Both sides are full: the teams closest to those set that keep pairs together.
  const { teamA, teamB } = possibleMatchups(groupPlayers(group), partners)[0];
  return { ...group, teamA: [...teamA], teamB: [...teamB] };
}

function moveToSide(group: LineUpGroup, id: PlayerId, side: TeamSide): LineUpGroup {
  const left = withSide(group, otherSide(side), sidePlayers(group, otherSide(side)).filter((p) => p !== id));
  return withSide(left, side, [...sidePlayers(left, side), id]);
}

/** The teams for a full group: the two sides as they were set. */
export function groupMatchup(group: LineUpGroup, partners: Partners): Matchup {
  const { teamA, teamB } = withPairsTogether(group, partners);
  return { teamA: [teamA[0], teamA[1]], teamB: [teamB[0], teamB[1]] };
}

/**
 * Brings together any fixed pair standing on opposite sides of a group — for
 * when two players who have already lined up are made a pair.
 */
export function pairsTogetherInGroups(state: AppState): AppState {
  const partners = fixedPartners(state.players);
  if (!state.groups.some((group) => splitPair(group, partners))) return state;
  return { ...state, groups: state.groups.map((group) => withPairsTogether(group, partners)) };
}

/** Puts each full group, first in line first, on an empty court. */
export function startLineUpGames(state: AppState): AppState {
  const partners = fixedPartners(state.players);
  let courts = state.courts;
  let groups = state.groups;
  for (let courtIdx = 0; courtIdx < courts.length; courtIdx++) {
    if (isPlaying(courts[courtIdx])) continue;
    const next = groups.find(isFull);
    if (!next) break;
    courts = replaceAt(courts, courtIdx, startGame(courts[courtIdx], groupMatchup(next, partners), 'line-up'));
    groups = groups.filter((group) => group.id !== next.id);
  }
  return courts === state.courts ? state : { ...state, courts, groups };
}

/**
 * Groups only exist in line-up mode. Under any other rules everyone waits in
 * one line: those who had lined up go to the front, in order, ahead of the
 * waitlist, with fixed pairs standing together.
 */
export function foldGroupsIntoWaiting(state: AppState): AppState {
  const waiting = keepPairsTogether(
    [...playersInGroups(state.groups), ...state.waiting],
    fixedPartners(state.players)
  );
  return { ...state, waiting, groups: [] };
}
