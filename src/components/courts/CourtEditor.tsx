import { useState } from 'react';
import { playersOnCourts } from '../../game/courts';
import { useStore } from '../../state/store';
import type { ActiveCourt, Matchup, PlayerId, Team, TeamSide } from '../../types';
import { replaceAt } from '../../util';
import CourtHeader from './CourtHeader';

interface Props {
  court: ActiveCourt;
  courtIdx: number;
  /** Called when the edit is saved or cancelled. */
  onDone: () => void;
}

/** Swaps the players on a court for others who aren't on a court. */
export default function CourtEditor({ court, courtIdx, onDone }: Props) {
  const { state, dispatch } = useStore();
  const [teams, setTeams] = useState<Matchup>({ teamA: court.teamA, teamB: court.teamB });

  const chosen = [...teams.teamA, ...teams.teamB];
  const onOtherCourts = playersOnCourts(state.courts.filter((_, i) => i !== courtIdx));

  // A slot offers the player already in it, plus anyone who isn't in another
  // slot or on another court.
  const optionsFor = (current: PlayerId) =>
    state.players.filter(
      (player) =>
        player.id === current || (!chosen.includes(player.id) && !onOtherCourts.includes(player.id))
    );

  const setSlot = (side: TeamSide, slot: number, id: PlayerId) => {
    const key = side === 'A' ? 'teamA' : 'teamB';
    setTeams({ ...teams, [key]: replaceAt(teams[key], slot, id) as Team });
  };

  const save = () => {
    dispatch({ type: 'EDIT_COURT_PLAYERS', courtIdx, teamA: teams.teamA, teamB: teams.teamB });
    onDone();
  };

  const teamSlots = (side: TeamSide, team: Team) => (
    <div className="court-edit-team">
      <div className="team-label">Team {side}</div>
      {team.map((id, slot) => (
        <select
          key={slot}
          className="court-edit-select"
          value={id}
          onChange={(e) => setSlot(side, slot, e.target.value)}
        >
          {optionsFor(id).map((player) => (
            <option key={player.id} value={player.id}>{player.name}</option>
          ))}
        </select>
      ))}
    </div>
  );

  return (
    <div className="court court-editing">
      <CourtHeader title={`Court ${court.id} — Edit Players`} source={court.source} />
      <div className="court-edit-teams">
        {teamSlots('A', teams.teamA)}
        <div className="court-edit-vs">VS</div>
        {teamSlots('B', teams.teamB)}
      </div>
      <div className="court-edit-actions">
        <button className="btn btn-ghost" onClick={onDone}>Cancel</button>
        <button className="btn btn-primary" onClick={save}>Save</button>
      </div>
    </div>
  );
}
