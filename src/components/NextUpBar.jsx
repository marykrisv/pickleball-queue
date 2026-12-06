import React from 'react';
import { useStore, getNextBracket } from '../state.jsx';
import { getQueueMode, roundRobinHold } from '../util.js';

const MODE_BADGES = {
  roundRobin: { className: 'round-robin', label: 'Round Robin Mode' },
  single: { className: 'single', label: 'Winners Stay Mode' },
  brackets: { className: 'brackets', label: 'W/L Brackets Mode' },
};

function getNext(state) {
  if (roundRobinHold(state)) {
    return { name: 'Mixing with the next court', detail: 'The four in line just played together — waiting for another court to finish' };
  }
  if (getQueueMode(state) !== 'brackets') {
    if (state.waiting.length >= 4) return { name: 'Waiting line', detail: `${state.waiting.length} in line` };
    if (state.waiting.length === 0) return { name: 'No one queued', detail: '' };
    return { name: 'Waiting for more...', detail: `${state.waiting.length} in line — need 4` };
  }
  if (state.waiting.length >= 4) return { name: 'Initial', detail: `${state.waiting.length} players waiting` };
  const w = state.winnersQueue.length, l = state.losersQueue.length, wait = state.waiting.length;
  if (w + l + wait === 0) return { name: 'No one queued', detail: '' };
  // Use the alternating preference from state — winners <-> losers <-> winners.
  const nextBracket = getNextBracket(w, l, state.nextBracket);
  const intendedQ = nextBracket === 'winners' ? w : l;
  const label = nextBracket === 'winners' ? 'Winners bracket' : 'Losers bracket';
  if (intendedQ >= 4) return { name: label, detail: `${intendedQ} ready` };
  const total = intendedQ + wait;
  return { name: label, detail: `${total} queued — need 4` };
}

export default function NextUpBar() {
  const { state, dispatch } = useStore();
  const mode = getQueueMode(state);
  const label = mode === 'brackets' ? 'Next bracket up' : 'Next up';

  if (!state.started) {
    return (
      <div className="next-up">
        <div>
          <div className="next-up-label">{label}</div>
          <div className="next-up-value">Add players to get started</div>
        </div>
        <button
          className="btn-ghost undo-btn"
          onClick={() => dispatch({ type: 'UNDO' })}
          disabled={state.undoStack.length === 0}
          title={state.undoStack.length > 0 ? `Undo: ${state.undoStack[state.undoStack.length - 1].label}` : 'Nothing to undo'}
          style={{ marginLeft: 'auto' }}
        >
          ↶ Undo
        </button>
      </div>
    );
  }

  const next = getNext(state);
  const anyEmpty = state.courts.some((c) => !c.teamA);
  const willAuto = anyEmpty && (
    next.name === 'Initial' ||
    next.name === 'Waiting line' ||
    next.name.startsWith('Winners') ||
    next.name.startsWith('Losers')
  );
  let detail = willAuto ? next.detail + ' — auto-fills as soon as 4 are ready' : next.detail;
  if (mode === 'single') detail += (detail ? ' • ' : '') + 'Winners stay & split, out after 2-game streak';
  if (mode === 'roundRobin' && !roundRobinHold(state)) {
    detail += (detail ? ' • ' : '') + 'All four rotate off after each game, partners mix';
  }

  return (
    <div className="next-up">
      <div>
        <div className="next-up-label">{label}</div>
        <div className="next-up-value">{next.name}</div>
      </div>
      <div className="next-up-detail">{detail}</div>
      <span className={`mode-badge ${MODE_BADGES[mode].className}`}>{MODE_BADGES[mode].label}</span>
      <button
        className="btn-ghost undo-btn"
        onClick={() => dispatch({ type: 'UNDO' })}
        disabled={state.undoStack.length === 0}
        title={
          state.undoStack.length > 0
            ? `Undo: ${state.undoStack[state.undoStack.length - 1].label} (${state.undoStack.length} step${state.undoStack.length === 1 ? '' : 's'})`
            : 'Nothing to undo'
        }
      >
        ↶ Undo
      </button>
    </div>
  );
}
