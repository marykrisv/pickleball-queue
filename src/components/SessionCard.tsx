import { useEffect, useState } from 'react';
import { playedCount, totalPlayTimeMs } from '../exports';
import { isPlaying } from '../game/courts';
import { playerName } from '../game/players';
import { applyResult, gameRecord } from '../game/results';
import { loadArchivedSessions, saveArchivedSessions, SESSIONS_KEY } from '../state/storage';
import { useStore } from '../state/store';
import type { ActiveCourt, AppState, ArchivedSession, TeamSide } from '../types';
import { formatDuration, todayISO } from '../util';

/** The winning side picked for each court still playing, by court index. */
type PickedWinners = Record<number, TeamSide>;

/**
 * The session as it will be archived: the live players and history, plus a
 * result for each game in progress that had a winner picked.
 */
function archiveSession(state: AppState, pickedWinners: PickedWinners): ArchivedSession {
  let players = state.players;
  let history = state.history;
  for (const [courtIdx, side] of Object.entries(pickedWinners)) {
    const court = state.courts[Number(courtIdx)];
    if (!court || !isPlaying(court)) continue;
    const [winners, losers] = side === 'A' ? [court.teamA, court.teamB] : [court.teamB, court.teamA];
    players = applyResult(players, winners, losers);
    history = [gameRecord(court, players, winners, losers), ...history];
  }

  return {
    id: state.sessionId,
    name: state.sessionName || 'Untitled Session',
    date: state.sessionDate,
    endedAt: new Date().toISOString(),
    players,
    history: history.map((game) => ({ ...game, time: new Date(game.time).toISOString() })),
  };
}

/** How many sessions are in Past Sessions, kept in step with other tabs. */
function useArchivedCount(): [number, (count: number) => void] {
  const [count, setCount] = useState(() => loadArchivedSessions().length);
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SESSIONS_KEY || e.key === null) setCount(loadArchivedSessions().length);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  return [count, setCount];
}

export default function SessionCard({ onOpenPast }: { onOpenPast: () => void }) {
  const { state, dispatch } = useStore();
  const [archivedCount, setArchivedCount] = useArchivedCount();
  const [confirming, setConfirming] = useState<'new' | 'end' | null>(null);

  const isEmpty = state.players.length === 0 && state.history.length === 0;
  const showToast = (msg: string) => dispatch({ type: 'TOAST', msg });

  const startNew = () => {
    setConfirming(null);
    dispatch({ type: 'NEW_SESSION' });
    showToast('New session started');
  };

  const onNew = () => {
    // Nothing to lose, so no need to ask.
    if (isEmpty) dispatch({ type: 'NEW_SESSION' });
    else setConfirming('new');
  };

  const onEnd = () => {
    if (isEmpty) showToast('Nothing to save — session is empty');
    else setConfirming('end');
  };

  const endSession = (pickedWinners: PickedWinners) => {
    setConfirming(null);
    const archived = archiveSession(state, pickedWinners);
    // Ended before, then undone and ended again: the new copy takes its place.
    const earlier = loadArchivedSessions().filter((session) => session.id !== archived.id);
    const sessions = [archived, ...earlier];
    if (!saveArchivedSessions(sessions)) {
      showToast('Could not save (storage unavailable)');
      return;
    }
    setArchivedCount(sessions.length);
    dispatch({ type: 'END_SESSION_LOCAL', msg: `"${archived.name}" saved` });
  };

  return (
    <div className="card session-card">
      <div className="session-header">
        <input
          type="text"
          placeholder="Session name"
          maxLength={80}
          value={state.sessionName || ''}
          onChange={(e) => dispatch({ type: 'SET_SESSION_NAME', value: e.target.value })}
        />
        <input
          type="date"
          value={state.sessionDate || todayISO()}
          onChange={(e) => dispatch({ type: 'SET_SESSION_DATE', value: e.target.value })}
        />
        <button className="btn-ghost" onClick={onNew}>New</button>
        <button className="btn-success" onClick={onEnd} disabled={isEmpty}>
          End Session
        </button>
        <button className="btn-ghost" onClick={onOpenPast}>
          Past Sessions{' '}
          {archivedCount > 0 && <span className="pill">{archivedCount}</span>}
        </button>
      </div>

      {confirming === 'new' && (
        <div className="confirm-bar">
          <span className="confirm-msg">
            Start a new session? Current players and games will be cleared.
          </span>
          <div className="confirm-actions">
            <button className="btn-ghost" onClick={() => setConfirming(null)}>Cancel</button>
            <button className="btn-primary" onClick={startNew}>Yes, start new</button>
          </div>
        </div>
      )}

      {confirming === 'end' && (
        <EndSessionConfirm onCancel={() => setConfirming(null)} onConfirm={endSession} />
      )}

      <div className="session-stats">
        <StatTile kind="players" label="Players" value={state.players.length} />
        <StatTile kind="played" label="Played" value={playedCount(state)} />
        <StatTile kind="games" label="Games" value={state.history.length} />
        <StatTile kind="time" label="Total Play Time" value={formatDuration(totalPlayTimeMs(state))} />
      </div>
    </div>
  );
}

function StatTile({ kind, label, value }: { kind: string; label: string; value: string | number }) {
  return (
    <div className={`stat-tile stat-${kind}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
    </div>
  );
}

interface EndSessionConfirmProps {
  onCancel: () => void;
  onConfirm: (pickedWinners: PickedWinners) => void;
}

/**
 * Asks before archiving the session. Games still in progress can be given a
 * winner first; any left without one are saved without a result.
 */
function EndSessionConfirm({ onCancel, onConfirm }: EndSessionConfirmProps) {
  const { state } = useStore();
  const [pickedWinners, setPickedWinners] = useState<PickedWinners>({});

  const gamesInProgress = state.courts.flatMap((court, courtIdx) =>
    isPlaying(court) ? [{ court, courtIdx }] : []
  );
  const allPicked = Object.keys(pickedWinners).length >= gamesInProgress.length;
  const teamNames = (court: ActiveCourt, side: TeamSide) =>
    (side === 'A' ? court.teamA : court.teamB).map((id) => playerName(state.players, id)).join(' & ');

  return (
    <div className="confirm-bar confirm-bar-end">
      <div className="confirm-end-top">
        <span className="confirm-msg">
          {gamesInProgress.length > 0
            ? 'Record the last game result before saving:'
            : `Save "${state.sessionName}" to Past Sessions?`}
        </span>
        <div className="confirm-actions">
          <button className="btn-ghost" onClick={onCancel}>Cancel</button>
          <button className="btn-success" onClick={() => onConfirm(pickedWinners)}>
            {allPicked ? 'Save Session' : 'Skip & Save'}
          </button>
        </div>
      </div>
      {gamesInProgress.map(({ court, courtIdx }) => {
        const pickButton = (side: TeamSide) => (
          <button
            className={pickedWinners[courtIdx] === side ? 'btn-success' : 'btn-ghost'}
            onClick={() => setPickedWinners({ ...pickedWinners, [courtIdx]: side })}
          >
            {teamNames(court, side)} won
          </button>
        );
        return (
          <div key={court.id} className="court-result-row">
            <span className="court-result-label">Court {court.id}</span>
            {pickButton('A')}
            <span className="court-result-vs">vs</span>
            {pickButton('B')}
          </div>
        );
      })}
    </div>
  );
}
