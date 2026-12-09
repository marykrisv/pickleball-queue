import React from 'react';
import { useStore, getNextBracket } from '../state.jsx';
import { getQueueMode, pickRoundRobinFour, roundRobinHold, fixedPartners } from '../util.js';

const MODE_PILLS = { roundRobin: 'Round robin', single: 'Winners stay', brackets: 'W/L brackets' };

function QueueList({ ids, players, nextIds = [] }) {
  if (ids.length === 0) return <div className="queue-list-empty">—</div>;
  const partners = fixedPartners(players);
  const nameOf = (id) => players.find((pl) => pl.id === id)?.name || '?';
  return (
    <ul className="queue-list">
      {ids.map((pid, i) => {
        const p = players.find((pl) => pl.id === pid);
        const isNext = nextIds.includes(pid);
        return (
          <li key={pid + '-' + i} className={isNext ? 'queue-up-next' : undefined}>
            {i + 1}. {p ? p.name : '?'}
            {partners.has(pid) && (
              <span className="pair-mark" title={`Always plays with ${nameOf(partners.get(pid))}`}>
                🔗 {nameOf(partners.get(pid))}
              </span>
            )}
            {isNext && <span className="queue-up-next-tag">next</span>}
          </li>
        );
      })}
    </ul>
  );
}

export default function QueuesCard() {
  const { state, dispatch } = useStore();
  const mode = getQueueMode(state);
  const single = mode !== 'brackets';

  // Round robin can reach slightly past the first four to avoid repeat
  // matchups, so mark exactly who is going on next.
  const roundRobinNext =
    mode === 'roundRobin' && state.started && !roundRobinHold(state)
      ? pickRoundRobinFour(state.waiting, state.pairings, fixedPartners(state.players)) || []
      : [];

  // In bracket mode, always show which bracket is up next so the user can see
  // the winners <-> losers alternation regardless of whether initial waiting is also filling.
  const nextBracket = !single && state.started
    ? getNextBracket(state.winnersQueue.length, state.losersQueue.length, state.nextBracket)
    : null;

  const restingPlayers = state.players.filter((p) => p.resting);

  return (
    <div className="card">
      <h2>
        Queues <span className="pill">{MODE_PILLS[mode]}</span>
      </h2>
      <div className={`queues-grid ${single ? 'single' : ''}`}>
        {!single && (
          <>
            <div className={`queue-card winners${nextBracket === 'winners' ? ' queue-next' : ''}`}>
              <h3>
                Winners <span className="count">{state.winnersQueue.length}</span>
                {nextBracket === 'winners' && <span className="queue-next-badge">NEXT ▶</span>}
              </h3>
              <QueueList ids={state.winnersQueue} players={state.players} />
            </div>
            <div className={`queue-card losers${nextBracket === 'losers' ? ' queue-next' : ''}`}>
              <h3>
                Losers <span className="count">{state.losersQueue.length}</span>
                {nextBracket === 'losers' && <span className="queue-next-badge">NEXT ▶</span>}
              </h3>
              <QueueList ids={state.losersQueue} players={state.players} />
            </div>
          </>
        )}
        <div className="queue-card initial">
          <h3>{single ? 'Waiting Line' : 'Waiting'} <span className="count">{state.waiting.length}</span></h3>
          <QueueList ids={state.waiting} players={state.players} nextIds={roundRobinNext} />
        </div>
      </div>

      {restingPlayers.length > 0 && (
        <div className="resting-section">
          <h3 className="resting-title">
            Resting <span className="count">{restingPlayers.length}</span>
          </h3>
          <ul className="resting-list">
            {restingPlayers.map((p) => (
              <li key={p.id} className="resting-row">
                <span>💤 {p.name}</span>
                <button
                  className="btn-ghost resting-resume"
                  onClick={() => dispatch({ type: 'TOGGLE_PLAYER_REST', id: p.id })}
                  title="Resume playing"
                >
                  Resume
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
