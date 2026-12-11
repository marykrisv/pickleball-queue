// Fixed pairs: two players linked through `pairedWith` are always picked
// together and always put on the same team. A pair can be made at any time; if
// the two are apart when it is made, they join up as they come off the court.
// A pair ends when either player rests or is removed.

import type { Court, Player, PlayerId } from '../types';
import { playersOnCourts } from './courts';

/** Player id -> their fixed partner's id. */
export type Partners = ReadonlyMap<PlayerId, PlayerId>;

/** Every player in a valid two-way link, mapped to their partner. */
export function fixedPartners(players: readonly Player[]): Partners {
  const byId = new Map(players.map((player) => [player.id, player]));
  const partners = new Map<PlayerId, PlayerId>();
  for (const player of players) {
    const partner = player.pairedWith ? byId.get(player.pairedWith) : undefined;
    if (partner && partner.id !== player.id && partner.pairedWith === player.id) {
      partners.set(player.id, partner.id);
    }
  }
  return partners;
}

/**
 * The one active player without a fixed partner when every other active
 * player is in a pair. Pairs never split, so nobody is free to team up with
 * them: they can't play until a pair is unpaired or someone else joins.
 */
export function loneUnpaired(players: readonly Player[]): PlayerId | null {
  const partners = fixedPartners(players);
  if (partners.size === 0) return null;
  const unpaired = players.filter((player) => !player.resting && !partners.has(player.id));
  return unpaired.length === 1 ? unpaired[0].id : null;
}

/**
 * Players who are off the court while their fixed partner is still playing.
 * They wait in line, and aren't picked for a game, until the partner joins them.
 */
export function waitingForPartner(partners: Partners, courts: readonly Court[]): Set<PlayerId> {
  const onCourt = new Set(playersOnCourts(courts));
  const waiting = new Set<PlayerId>();
  for (const [id, partner] of partners) {
    if (onCourt.has(partner) && !onCourt.has(id)) waiting.add(id);
  }
  return waiting;
}

/**
 * Splits a line into the units that move together: a fixed pair standing in
 * the same line is one unit of two (at the place of whichever partner is
 * further ahead); everyone else is a unit of one.
 */
function unitsInLine(line: readonly PlayerId[], partners: Partners): PlayerId[][] {
  const inLine = new Set(line);
  const grouped = new Set<PlayerId>();
  const units: PlayerId[][] = [];
  for (const id of line) {
    if (grouped.has(id)) continue;
    grouped.add(id);
    const partner = partners.get(id);
    if (partner != null && inLine.has(partner) && !grouped.has(partner)) {
      grouped.add(partner);
      units.push([id, partner]);
    } else {
      units.push([id]);
    }
  }
  return units;
}

/** Reorders a line so each fixed pair stands together. */
export function keepPairsTogether(line: readonly PlayerId[], partners: Partners): PlayerId[] {
  return unitsInLine(line, partners).flat();
}

/**
 * The earliest `size` players in `line` that keep fixed pairs whole: a pair is
 * taken together or not at all, so someone further back may be taken ahead of
 * a pair that doesn't fit. Returns null if no such group exists.
 */
export function takeFromLine(
  line: readonly PlayerId[],
  size: number,
  partners: Partners
): PlayerId[] | null {
  const units = unitsInLine(line, partners);

  // Take or skip each unit in turn, preferring to take the ones nearest the front.
  const takeFrom = (unitIdx: number, spotsLeft: number): PlayerId[] | null => {
    if (spotsLeft === 0) return [];
    if (unitIdx >= units.length) return null;
    const unit = units[unitIdx];
    if (unit.length <= spotsLeft) {
      const rest = takeFrom(unitIdx + 1, spotsLeft - unit.length);
      if (rest) return [...unit, ...rest];
    }
    return takeFrom(unitIdx + 1, spotsLeft);
  };

  return takeFrom(0, size);
}
