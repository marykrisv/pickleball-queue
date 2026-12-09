import { fixedPartners, waitingForPartner } from '../../game/fixedPairs';
import { usesSingleLine } from '../../game/queueTypes';
import { roundRobinHold } from '../../game/roundRobin';
import { useStore } from '../../state/store';
import type { AppState, EmptyCourt as EmptyCourtType, PlayerId } from '../../types';
import CourtHeader from './CourtHeader';

/** Why the court is empty, or what it is waiting for. */
function emptyCourtMessage(state: AppState): string {
  // Someone paired mid-game holds their place in line until their partner's game ends.
  const held = waitingForPartner(fixedPartners(state.players), state.courts);
  const ready = (line: readonly PlayerId[]) => line.filter((id) => !held.has(id)).length;
  const waiting = ready(state.waiting);
  const winners = ready(state.winnersQueue);
  const losers = ready(state.losersQueue);

  if (roundRobinHold(state)) return 'Waiting for another court to finish so players can mix';

  if (usesSingleLine(state.queueType)) {
    if (state.waiting.length === 0) return 'All players are on courts';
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

export default function EmptyCourt({ court }: { court: EmptyCourtType }) {
  const { state } = useStore();
  return (
    <div className="court empty">
      <CourtHeader title={`Court ${court.id}`} source={null} />
      <div className="court-empty-msg">{emptyCourtMessage(state)}</div>
    </div>
  );
}
