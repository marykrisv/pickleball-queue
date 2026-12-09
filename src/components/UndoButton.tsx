import type { CSSProperties } from 'react';
import { useStore } from '../state/store';
import { plural } from '../util';

export default function UndoButton({ style }: { style?: CSSProperties }) {
  const { state, dispatch } = useStore();
  const steps = state.undoStack.length;
  const last = state.undoStack.at(-1);

  return (
    <button
      className="btn-ghost undo-btn"
      onClick={() => dispatch({ type: 'UNDO' })}
      disabled={!last}
      title={last ? `Undo: ${last.label} (${steps} ${plural(steps, 'step')})` : 'Nothing to undo'}
      style={style}
    >
      ↶ Undo
    </button>
  );
}
