import { playsNextRound } from '../game/fillCourts';
import { fixedPartners, loneUnpaired, waitingForPartner } from '../game/fixedPairs';
import { getNextBracket } from '../game/lines';
import { playerName } from '../game/players';
import { usesSingleLine } from '../game/queueTypes';
import { useStore } from '../state/store';
import type { Bracket, PlayerId, QueueType } from '../types';
import LineUpQueues from './LineUpQueues';

const MODE_PILLS: Record<QueueType, string> = {
  roundRobin: 'Round robin',
  winnersStay: 'Winners stay',
  brackets: 'W/L brackets',
  lineUp: 'Line up',
};

export default function QueuesCard() {
  const { state } = useStore();
  return (
    <div className="card">
      <h2>
        Queues <span className="pill">{MODE_PILLS[state.queueType]}</span>
      </h2>
      {state.queueType === 'lineUp' ? <LineUpQueues /> : <WaitingLines />}
      <RestingList />
    </div>
  );
}

/** The lines players wait in under the automatic queue types. */
function WaitingLines() {
  const { state } = useStore();
  const singleLine = usesSingleLine(state.queueType);
  // In bracket mode, always show which bracket is up next so the alternation is
  // visible even while the waiting line is also filling courts.
  const nextBracket =
    !singleLine && state.started
      ? getNextBracket(state.winnersQueue.length, state.losersQueue.length, state.nextBracket)
      : null;

  return (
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
        <QueueList ids={state.waiting} nextIds={playsNextRound(state)} />
      </div>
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
      <QueueList ids={ids} />
    </div>
  );
}

interface QueueListProps {
  ids: readonly PlayerId[];
  /** Players to mark as going on next. */
  nextIds?: readonly PlayerId[];
}

function QueueList({ ids, nextIds = [] }: QueueListProps) {
  const { players, courts } = useStore().state;
  if (ids.length === 0) return <div className="queue-list-empty">—</div>;
  const partners = fixedPartners(players);
  // Paired mid-game: they hold their place until their partner's game ends.
  const waitingForTheirPartner = waitingForPartner(partners, courts);
  // Everyone else is in a fixed pair, so this player has nobody to team up with.
  const cantPlay = loneUnpaired(players);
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
                🔗 {waitingForTheirPartner.has(id) && 'waiting for '}
                {playerName(players, partnerId)}
              </span>
            )}
            {isNext && <span className="queue-up-next-tag">next</span>}
            {id === cantPlay && (
              <span
                className="queue-no-partner-tag"
                title="Everyone else is in a fixed pair, and pairs never split. Unpair a pair or add a player so they have someone to team up with."
              >
                no one to team with
              </span>
            )}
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
