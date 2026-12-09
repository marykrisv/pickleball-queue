import { useState } from 'react';
import { exportCsv, exportJson, exportMarkdown, exportPdf, liveStateAsSession } from '../exports';
import { useStore } from '../state/store';
import LeaderboardTable from './LeaderboardTable';

export default function LeaderboardCard() {
  const { state, dispatch } = useStore();
  const [open, setOpen] = useState(false);

  const session = liveStateAsSession(state);
  const showToast = (msg: string) => dispatch({ type: 'TOAST', msg });

  return (
    <div className={`leaderboard-card ${open ? 'open' : ''}`}>
      <button className="leaderboard-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="label">
          Leaderboard <span className="pill">{state.players.length}</span>
        </span>
        <span className="chevron">▾</span>
      </button>
      {open && (
        <div className="leaderboard-content">
          {state.players.length === 0 ? (
            <div className="leaderboard-empty">Add players to see the leaderboard</div>
          ) : (
            <LeaderboardTable players={state.players} />
          )}
          <div className="export-row">
            <button className="btn-ghost" onClick={() => exportCsv(session)}>CSV</button>
            <button className="btn-ghost" onClick={() => exportMarkdown(session, showToast)}>
              Copy Markdown
            </button>
            <button className="btn-ghost" onClick={() => exportJson(session)}>JSON</button>
            <button className="btn-ghost" onClick={() => exportPdf(session, showToast)}>
              Export PDF
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
