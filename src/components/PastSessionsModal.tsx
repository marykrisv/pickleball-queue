import { useState } from 'react';
import {
  archivedAsSession,
  exportCsv,
  exportJson,
  exportMarkdown,
  exportPdf,
  playedCount,
  totalPlayTimeMs,
} from '../exports';
import { loadArchivedSessions, saveArchivedSessions } from '../state/storage';
import { useStore } from '../state/store';
import type { ArchivedSession } from '../types';
import { formatDuration } from '../util';
import GameLogEntry from './GameLogEntry';
import LeaderboardTable from './LeaderboardTable';
import Modal from './Modal';

export default function PastSessionsModal({ onClose }: { onClose: () => void }) {
  const [sessions, setSessions] = useState(loadArchivedSessions);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const deleteSession = (id: string) => {
    const remaining = sessions.filter((session) => session.id !== id);
    saveArchivedSessions(remaining);
    setSessions(remaining);
    if (expandedId === id) setExpandedId(null);
  };

  return (
    <Modal title="Past Sessions" onClose={onClose}>
      {sessions.length === 0 ? (
        <div className="past-sessions-empty">
          No archived sessions yet. Click "End Session" to save your current one.
        </div>
      ) : (
        sessions.map((session) => (
          <ArchivedSessionRow
            key={session.id}
            session={session}
            expanded={expandedId === session.id}
            onToggle={() => setExpandedId(expandedId === session.id ? null : session.id)}
            onDelete={() => deleteSession(session.id)}
          />
        ))
      )}
    </Modal>
  );
}

interface RowProps {
  session: ArchivedSession;
  expanded: boolean;
  onToggle: () => void;
  onDelete: () => void;
}

function ArchivedSessionRow({ session, expanded, onToggle, onDelete }: RowProps) {
  const { dispatch } = useStore();
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const summary = archivedAsSession(session);
  const showToast = (msg: string) => dispatch({ type: 'TOAST', msg });
  const ended = session.endedAt ? new Date(session.endedAt).toLocaleString() : '';

  return (
    <div className="archived-session">
      <div className="archived-session-header">
        <div>
          <strong>{session.name}</strong>
          <div className="meta">
            {session.date} • {session.players.length} players ({playedCount(session)} played) •{' '}
            {session.history.length} games • {formatDuration(totalPlayTimeMs(session))} play time
            {ended ? ` • ended ${ended}` : ''}
          </div>
        </div>
        <div className="archived-session-actions">
          <button className="btn-primary" onClick={onToggle}>{expanded ? 'Hide' : 'View'}</button>
          <button className="btn-ghost" onClick={() => exportCsv(summary)}>CSV</button>
          <button className="btn-ghost" onClick={() => exportMarkdown(summary, showToast)}>
            Markdown
          </button>
          <button className="btn-ghost" onClick={() => exportJson(summary)}>JSON</button>
          <button className="btn-ghost" onClick={() => exportPdf(summary, showToast)}>PDF</button>
          {confirmingDelete ? (
            <>
              <button className="btn-danger" onClick={onDelete}>Confirm Delete</button>
              <button className="btn-ghost" onClick={() => setConfirmingDelete(false)}>Cancel</button>
            </>
          ) : (
            <button className="btn-danger" onClick={() => setConfirmingDelete(true)}>Delete</button>
          )}
        </div>
      </div>
      {expanded && <ArchivedSessionDetails session={session} />}
    </div>
  );
}

function ArchivedSessionDetails({ session }: { session: ArchivedSession }) {
  const gamesInOrder = [...session.history].reverse();
  return (
    <div className="archived-session-details">
      <h4>Leaderboard</h4>
      <LeaderboardTable players={session.players} />
      <h4>Game Log</h4>
      <div className="archived-game-log">
        {gamesInOrder.length === 0 ? (
          <div className="empty-state" style={{ padding: 8 }}>No games recorded</div>
        ) : (
          gamesInOrder.map((game, i) => <GameLogEntry key={i} game={game} number={i + 1} />)
        )}
      </div>
    </div>
  );
}
