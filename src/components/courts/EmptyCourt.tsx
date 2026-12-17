import { useState } from 'react';
import { playersOnCourts } from '../../game/courts';
import { heldInLine } from '../../game/fillCourts';
import { GROUP_SIZE, groupSize } from '../../game/lineUp';
import { usesSingleLine } from '../../game/queueTypes';
import { courtDoneThisRound, waitingForRound } from '../../game/roundRobin';
import { useStore } from '../../state/store';
import type { AppState, EmptyCourt as EmptyCourtType, PlayerId } from '../../types';
import CourtEditor from './CourtEditor';
import CourtHeader from './CourtHeader';

/** Why the court is empty, or what it is waiting for. */
function emptyCourtMessage(state: AppState, court: EmptyCourtType): string {
  if (state.queueType === 'lineUp') {
    // A group of four would already be on this court, so the line has none.
    if (state.groups.length === 0) return 'Waiting for players to line up';
    const missing = GROUP_SIZE - groupSize(state.groups[0]);
    return `Waiting for a group of four — the first group needs ${missing} more`;
  }

  // Some people in line can't go on yet: round robin waits for every court to
  // finish, and someone paired mid-game waits for their partner's game to end.
  const held = heldInLine(state);
  const ready = (line: readonly PlayerId[]) => line.filter((id) => !held.has(id)).length;
  const waiting = ready(state.waiting);
  const winners = ready(state.winnersQueue);
  const losers = ready(state.losersQueue);

  if (usesSingleLine(state.queueType)) {
    if (state.waiting.length === 0) return 'All players are on courts';
    if (courtDoneThisRound(state, court.id) || (waiting < 4 && waitingForRound(state).size > 0)) {
      return 'Waiting for the other courts to finish so players can mix';
    }
    if (waiting < state.waiting.length && waiting < 4) {
      return `Waiting for ${4 - waiting} more — ${state.waiting.length - waiting} in line waiting for a partner to finish`;
    }
    if (waiting < 4) return `Waiting for ${4 - waiting} more — currently ${waiting} in line`;
    return 'Loading next game...';
  }

  if (waiting > 0 && waiting < 4) return `Waiting for ${4 - waiting} more in initial round`;
  if (winners >= 4 || losers >= 4 || waiting >= 4) return 'Loading next game...';
  if (winners + losers + waiting === 0) return 'All players are on courts';
  return `Waiting for next bracket — W:${winners}, L:${losers}`;
}

interface Props {
  court: EmptyCourtType;
  courtIdx: number;
}

/** A court with no game on it: why it is waiting, and a way to pick its players by hand. */
export default function EmptyCourt({ court, courtIdx }: Props) {
  const { state } = useStore();
  const [picking, setPicking] = useState(false);

  if (picking) {
    return <CourtEditor court={court} courtIdx={courtIdx} onDone={() => setPicking(false)} />;
  }

  const offCourt = state.players.length - playersOnCourts(state.courts).length;
  return (
    <div className="court empty">
      <CourtHeader title={`Court ${court.id}`} source={null}>
        <button
          type="button"
          className="btn btn-ghost court-edit-btn"
          onClick={() => setPicking(true)}
          disabled={offCourt < 4}
          title={
            offCourt < 4
              ? "Needs four players who aren't on a court"
              : 'Choose four players yourself and start a game here'
          }
        >
          Pick players
        </button>
      </CourtHeader>
      <div className="court-empty-msg">{emptyCourtMessage(state, court)}</div>
    </div>
  );
}
