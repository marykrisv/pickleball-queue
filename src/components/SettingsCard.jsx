import React, { useEffect, useState } from 'react';
import { useStore } from '../state.jsx';
import { MIN_COURTS, MAX_COURTS, QUEUE_TYPE_AUTO, QUEUE_TYPE_ROUND_ROBIN } from '../util.js';

const QUEUE_TYPE_HINTS = {
  [QUEUE_TYPE_AUTO]:
    'Winners play winners and losers play losers. With fewer players it becomes king of the court: winners stay and split, out after 2 wins in a row.',
  [QUEUE_TYPE_ROUND_ROBIN]:
    'Everyone comes off after each game and rejoins the back of the line. Partners and opponents are mixed so you play with different people.',
};

export default function SettingsCard() {
  const { state, dispatch } = useStore();

  // Keep what's being typed separate from the real court count, so clearing the
  // field to retype a number doesn't change (or close) any courts mid-edit.
  const [courtsDraft, setCourtsDraft] = useState(String(state.numCourts));
  useEffect(() => {
    setCourtsDraft(String(state.numCourts));
  }, [state.numCourts]);

  const onCourtsChange = (e) => {
    const raw = e.target.value;
    setCourtsDraft(raw);
    const n = Number(raw);
    if (raw.trim() !== '' && Number.isInteger(n) && n >= MIN_COURTS && n <= MAX_COURTS) {
      dispatch({ type: 'SET_NUM_COURTS', value: n });
    }
  };

  const queueType = state.queueType || QUEUE_TYPE_AUTO;

  const onStart = () => dispatch({ type: 'START_GAMES' });
  const onReset = () => {
    if (!window.confirm('Reset all games and queues? Player stats will also be reset.')) return;
    dispatch({ type: 'RESET_ROUND' });
  };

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
            onBlur={() => setCourtsDraft(String(state.numCourts))}
          />
        </div>
        <div className="row">
          <label htmlFor="queueType">Queue type</label>
          <select
            id="queueType"
            value={queueType}
            onChange={(e) => dispatch({ type: 'SET_QUEUE_TYPE', value: e.target.value })}
          >
            <option value={QUEUE_TYPE_AUTO}>Winners / losers</option>
            <option value={QUEUE_TYPE_ROUND_ROBIN}>Round robin</option>
          </select>
        </div>
        <p className="setting-hint">{QUEUE_TYPE_HINTS[queueType]}</p>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button
          className="btn-success"
          style={{ flex: 1 }}
          onClick={onStart}
          disabled={state.players.length < 4 || state.started}
        >
          {state.started ? 'Round In Progress' : 'Start Games'}
        </button>
        <button className="btn-warning" style={{ flex: 1 }} onClick={onReset}>
          Reset Round
        </button>
      </div>
    </div>
  );
}
