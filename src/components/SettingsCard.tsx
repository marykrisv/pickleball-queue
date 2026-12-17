import { useEffect, useState, type ChangeEvent } from 'react';
import { MAX_COURTS, MIN_COURTS } from '../game/courts';
import { MIN_PLAYERS_TO_START } from '../game/players';
import { bracketsMinPlayers, isQueueType, QUEUE_TYPES, tooFewForBrackets } from '../game/queueTypes';
import { useStore } from '../state/store';
import type { QueueType } from '../types';
import { plural } from '../util';

const QUEUE_TYPE_INFO: Record<QueueType, { label: string; hint: string }> = {
  winnersStay: {
    label: 'Winners stay & split',
    hint: 'One line. Winners stay on and split up to face the next two in line; they come off after 2 wins in a row.',
  },
  brackets: {
    label: 'Winners / losers brackets',
    hint: 'Winners queue up to play other winners and losers play other losers, with the two brackets taking turns.',
  },
  roundRobin: {
    label: 'Round robin',
    hint: 'Everyone comes off after each game and waits for the other courts to finish. Then new games start together, with partners and opponents mixed so you play with different people. Sitting out is shared around evenly.',
  },
  lineUp: {
    label: 'Line up by name',
    hint: 'Everyone starts on the waitlist. A player lines up to start a line, and others join it on either side of the vs: as a partner, or to play against them. A line of four goes on the next free court, and after the game all four go back to the waitlist.',
  },
};

export default function SettingsCard() {
  const { state, dispatch } = useStore();
  const { numCourts, queueType, players, started } = state;

  // Keep what's being typed separate from the real court count, so clearing the
  // field to retype a number doesn't change (or close) any courts mid-edit.
  const [courtsDraft, setCourtsDraft] = useState(String(numCourts));
  useEffect(() => setCourtsDraft(String(numCourts)), [numCourts]);

  const onCourtsChange = (e: ChangeEvent<HTMLInputElement>) => {
    const typed = e.target.value;
    setCourtsDraft(typed);
    const count = Number(typed);
    const isValid = typed.trim() !== '' && Number.isInteger(count);
    if (isValid && count >= MIN_COURTS && count <= MAX_COURTS) {
      dispatch({ type: 'SET_NUM_COURTS', value: count });
    }
  };

  const onQueueTypeChange = (e: ChangeEvent<HTMLSelectElement>) => {
    if (isQueueType(e.target.value)) dispatch({ type: 'SET_QUEUE_TYPE', value: e.target.value });
  };

  const onReset = () => {
    if (!window.confirm('Reset all games and queues? Player stats will also be reset.')) return;
    dispatch({ type: 'RESET_ROUND' });
  };

  const bracketsShort =
    queueType === 'brackets' && players.length > 0 && tooFewForBrackets(players.length, numCourts);

  return (
    <div className="card">
      <h2>Settings</h2>
      <div className="controls">
        <div className="row">
          <label htmlFor="numCourts">Number of courts</label>
          <input
            id="numCourts"
            type="number"
            min={MIN_COURTS}
            max={MAX_COURTS}
            value={courtsDraft}
            onChange={onCourtsChange}
            onBlur={() => setCourtsDraft(String(numCourts))}
          />
        </div>
        <div className="row">
          <label htmlFor="queueType">Queue type</label>
          <select id="queueType" value={queueType} onChange={onQueueTypeChange}>
            {QUEUE_TYPES.map((type) => (
              <option key={type} value={type}>{QUEUE_TYPE_INFO[type].label}</option>
            ))}
          </select>
        </div>
        <p className="setting-hint">{QUEUE_TYPE_INFO[queueType].hint}</p>
        {bracketsShort && (
          <p className="setting-hint setting-warning">
            Brackets work best with {bracketsMinPlayers(numCourts)}+ players on {numCourts}{' '}
            {plural(numCourts, 'court')}. With {players.length}, courts can sit empty while a
            bracket waits for four players.
          </p>
        )}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button
          className="btn-success"
          style={{ flex: 1 }}
          onClick={() => dispatch({ type: 'START_GAMES' })}
          disabled={players.length < MIN_PLAYERS_TO_START || started}
        >
          {started ? 'Round In Progress' : 'Start Games'}
        </button>
        <button className="btn-warning" style={{ flex: 1 }} onClick={onReset}>
          Reset Round
        </button>
      </div>
    </div>
  );
}
