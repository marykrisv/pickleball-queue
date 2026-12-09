import { fixedPartners } from '../game/fixedPairs';
import { getNextBracket } from '../game/lines';
import { playerName } from '../game/players';
import { usesSingleLine } from '../game/queueTypes';
import { pickRoundRobinFour, roundRobinHold } from '../game/roundRobin';
import { useStore } from '../state/store';
import type { AppState, Bracket, Player, PlayerId, QueueType } from '../types';

const MODE_PILLS: Record<QueueType, string> = {
  roundRobin: 'Round robin',
  winnersStay: 'Winners stay',
  brackets: 'W/L brackets',
};

/**
 * Round robin can reach slightly past the first four to avoid repeat matchups,
 * so work out exactly who is going on next.
 */
function roundRobinNextUp(state: AppState): PlayerId[] {
  if (state.queueType !== 'roundRobin' || !state.started || roundRobinHold(state)) return [];
  return pickRoundRobinFour(state.waiting, state.pairings, fixedPartners(state.players)) ?? [];
}

export default function QueuesCard() {
  const { state } = useStore();
  const singleLine = usesSingleLine(state.queueType);

  // In bracket mode, always show which bracket is up next so the alternation is
  // visible even while the waiting line is also filling courts.
  const nextBracket =
    !singleLine && state.started
      ? getNextBracket(state.winnersQueue.length, state.losersQueue.length, state.nextBracket)
      : null;

  return (
    <div className="card">
      <h2>
        Queues <span className="pill">{MODE_PILLS[state.queueType]}</span>
      </h2>
      <div className={`queues-grid ${singleLine ? 'single' : ''}`}>
        {!singleLine && (
          <>
            <BracketQueue bracket="winners" isNext={nextBracket === 'winners'} />
            <BracketQueue bracket="losers" isNext={nextBracket === 'losers'} />
          </>
        )}
        <div className="queue-card initial">
          <h3>
            {singleLine ? 'Waiting Line' : 'Waiting'}{' '}
            <span className="count">{state.waiting.length}</span>
          </h3>
          <QueueList ids={state.waiting} players={state.players} nextIds={roundRobinNextUp(state)} />
        </div>
      </div>
      <RestingList />
    </div>
  );
}

function BracketQueue({ bracket, isNext }: { bracket: Bracket; isNext: boolean }) {
  const { state } = useStore();
  const ids = bracket === 'winners' ? state.winnersQueue : state.losersQueue;
  return (
    <div className={`queue-card ${bracket}${isNext ? ' queue-next' : ''}`}>
      <h3>
        {bracket === 'winners' ? 'Winners' : 'Losers'} <span className="count">{ids.length}</span>
        {isNext && <span className="queue-next-badge">NEXT ▶</span>}
      </h3>
      <QueueList ids={ids} players={state.players} />
    </div>
  );
}

interface QueueListProps {
  ids: readonly PlayerId[];
  players: readonly Player[];
  /** Players to mark as going on next. */
  nextIds?: readonly PlayerId[];
}

function QueueList({ ids, players, nextIds = [] }: QueueListProps) {
  if (ids.length === 0) return <div className="queue-list-empty">—</div>;
  const partners = fixedPartners(players);
  return (
    <ul className="queue-list">
      {ids.map((id, i) => {
        const partnerId = partners.get(id);
        const isNext = nextIds.includes(id);
        return (
          <li key={`${id}-${i}`} className={isNext ? 'queue-up-next' : undefined}>
            {i + 1}. {playerName(players, id)}
            {partnerId != null && (
              <span className="pair-mark" title={`Always plays with ${playerName(players, partnerId)}`}>
                🔗 {playerName(players, partnerId)}
              </span>
            )}
            {isNext && <span className="queue-up-next-tag">next</span>}
          </li>
        );
      })}
    </ul>
  );
}

function RestingList() {
  const { state, dispatch } = useStore();
  const resting = state.players.filter((player) => player.resting);
  if (resting.length === 0) return null;

  return (
    <div className="resting-section">
      <h3 className="resting-title">
        Resting <span className="count">{resting.length}</span>
      </h3>
      <ul className="resting-list">
        {resting.map((player) => (
          <li key={player.id} className="resting-row">
            <span>💤 {player.name}</span>
            <button
              className="btn-ghost resting-resume"
              onClick={() => dispatch({ type: 'TOGGLE_PLAYER_REST', id: player.id })}
              title="Resume playing"
            >
              Resume
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
