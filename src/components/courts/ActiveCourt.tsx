import { Fragment, useState, type FormEvent } from 'react';
import { MAX_SCORE, readScoreEntry } from '../../game/scores';
import { useStore } from '../../state/store';
import type { ActiveCourt as ActiveCourtType, Team, TeamSide } from '../../types';
import CourtEditor from './CourtEditor';
import CourtHeader from './CourtHeader';
import CourtTimer from './CourtTimer';
import PlayerOnCourt from './PlayerOnCourt';

interface Props {
  court: ActiveCourtType;
  courtIdx: number;
}

/** A court with a game in progress: who is playing, the timer and the score boxes. */
export default function ActiveCourt({ court, courtIdx }: Props) {
  const { dispatch } = useStore();
  const [editing, setEditing] = useState(false);
  const [typedA, setTypedA] = useState('');
  const [typedB, setTypedB] = useState('');

  if (editing) {
    return <CourtEditor court={court} courtIdx={courtIdx} onDone={() => setEditing(false)} />;
  }

  // The higher score wins. Nothing is saved until both scores are valid.
  const { winner, scoreA, scoreB, hint, problem } = readScoreEntry(typedA, typedB);

  const saveScore = (e: FormEvent) => {
    e.preventDefault();
    if (!winner) return;
    dispatch({ type: 'RECORD_WIN', courtIdx, team: winner, scoreA, scoreB });
  };

  return (
    <form className="court" onSubmit={saveScore}>
      <CourtHeader title={`Court ${court.id}`} source={court.source}>
        <button
          type="button"
          className="btn btn-ghost court-edit-btn"
          onClick={() => setEditing(true)}
          title="Edit players"
        >
          Edit
        </button>
      </CourtHeader>
      <div className="court-meta-row">
        <CourtTimer startTime={court.startTime} />
      </div>
      <div className="teams">
        <TeamBox
          side="A"
          team={court.teamA}
          courtId={court.id}
          won={winner === 'A'}
          score={typedA}
          onScoreChange={setTypedA}
        />
        <div className="team-divider">VS</div>
        <TeamBox
          side="B"
          team={court.teamB}
          courtId={court.id}
          won={winner === 'B'}
          score={typedB}
          onScoreChange={setTypedB}
        />
      </div>
      <div className={`score-hint${problem ? ' problem' : ''}`}>{hint}</div>
      <div className="court-actions single">
        <button type="submit" className="btn-success" disabled={!winner}>
          Save Score
        </button>
      </div>
    </form>
  );
}

interface TeamBoxProps {
  side: TeamSide;
  team: Team;
  courtId: number;
  /** True once the typed scores make this the winning team. */
  won: boolean;
  score: string;
  onScoreChange: (score: string) => void;
}

function TeamBox({ side, team, courtId, won, score, onScoreChange }: TeamBoxProps) {
  return (
    <div className={`team${won ? ' team-won' : ''}`}>
      <div className="team-label">Team {side}</div>
      <div className="team-players">
        {team.map((id, i) => (
          <Fragment key={id}>
            {i > 0 && <br />}
            <PlayerOnCourt id={id} />
          </Fragment>
        ))}
      </div>
      <input
        className="score-input"
        type="number"
        inputMode="numeric"
        min={0}
        max={MAX_SCORE}
        placeholder="Score"
        aria-label={`Court ${courtId} Team ${side} score`}
        value={score}
        onChange={(e) => onScoreChange(e.target.value)}
      />
    </div>
  );
}
