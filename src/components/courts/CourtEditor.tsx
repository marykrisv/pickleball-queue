import { useState } from 'react';
import { isPlaying, playersOnCourts } from '../../game/courts';
import { fixedPartners, takeFromLine } from '../../game/fixedPairs';
import { playersInGroups } from '../../game/lineUp';
import { useStore } from '../../state/store';
import type { AppState, Court, PlayerId, Team, TeamSide } from '../../types';
import { replaceAt } from '../../util';
import CourtHeader from './CourtHeader';

interface Props {
  court: Court;
  courtIdx: number;
  /** Called when the choice is saved or cancelled. */
  onDone: () => void;
}

/** The four places on a court: team A's two, then team B's two. Empty until someone is chosen. */
type Slots = (PlayerId | '')[];

/**
 * Chooses who plays on a court by hand: swaps players in a game in progress,
 * or picks four to start a game on an empty court.
 */
export default function CourtEditor({ court, courtIdx, onDone }: Props) {
  const { state, dispatch } = useStore();
  const playing = isPlaying(court);
  const [slots, setSlots] = useState<Slots>(() =>
    playing ? [...court.teamA, ...court.teamB] : firstFourInLine(state)
  );

  const onOtherCourts = playersOnCourts(state.courts.filter((_, i) => i !== courtIdx));

  // A slot offers the player already in it, plus anyone who isn't in another
  // slot or on another court.
  const optionsFor = (current: PlayerId | '') =>
    state.players.filter(
      (player) =>
        player.id === current || (!slots.includes(player.id) && !onOtherCourts.includes(player.id))
    );

  const complete = slots.every((id) => id !== '');
  const save = () => {
    if (!complete) return;
    const teamA = slots.slice(0, 2) as Team;
    const teamB = slots.slice(2) as Team;
    dispatch({ type: playing ? 'EDIT_COURT_PLAYERS' : 'FILL_COURT', courtIdx, teamA, teamB });
    onDone();
  };

  const teamSlots = (side: TeamSide, places: number[]) => (
    <div className="court-edit-team">
      <div className="team-label">Team {side}</div>
      {places.map((slot) => (
        <select
          key={slot}
          className="court-edit-select"
          aria-label={`Court ${court.id} Team ${side} player ${(slot % 2) + 1}`}
          value={slots[slot]}
          onChange={(e) => setSlots(replaceAt(slots, slot, e.target.value))}
        >
          {slots[slot] === '' && <option value="">Choose player…</option>}
          {optionsFor(slots[slot]).map((player) => (
            <option key={player.id} value={player.id}>
              {player.name}
              {player.resting ? ' (resting)' : ''}
            </option>
          ))}
        </select>
      ))}
    </div>
  );

  return (
    <div className="court court-editing">
      <CourtHeader
        title={`Court ${court.id} — ${playing ? 'Edit Players' : 'Pick Players'}`}
        source={playing ? court.source : null}
      />
      <div className="court-edit-teams">
        {teamSlots('A', [0, 1])}
        <div className="court-edit-vs">VS</div>
        {teamSlots('B', [2, 3])}
      </div>
      <div className="court-edit-actions">
        <button className="btn btn-ghost" onClick={onDone}>Cancel</button>
        <button className="btn btn-primary" onClick={save} disabled={!complete}>
          {playing ? 'Save' : 'Start Game'}
        </button>
      </div>
    </div>
  );
}

/**
 * A starting suggestion for an empty court: the first four in line, with any
 * fixed pair kept whole and on one team. Places are left empty if fewer than
 * four are in line.
 */
function firstFourInLine(state: AppState): Slots {
  const partners = fixedPartners(state.players);
  const line = [
    ...playersInGroups(state.groups),
    ...state.waiting,
    ...state.winnersQueue,
    ...state.losersQueue,
  ];
  const four = takeFromLine(line, 4, partners) ?? line.slice(0, 4);

  const inPair = (id: PlayerId) => {
    const partner = partners.get(id);
    return partner != null && four.includes(partner);
  };
  // Pairs first, so partners sit side by side on the same team.
  const seated: Slots = [...four.filter(inPair), ...four.filter((id) => !inPair(id))];
  while (seated.length < 4) seated.push('');
  return seated;
}
