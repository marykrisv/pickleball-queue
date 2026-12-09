import { useEffect, useState } from 'react';
import CourtsGrid from './components/courts/CourtsGrid';
import GameHistoryCard from './components/GameHistoryCard';
import LeaderboardCard from './components/LeaderboardCard';
import NextUpBar from './components/NextUpBar';
import PastSessionsModal from './components/PastSessionsModal';
import PlayersCard from './components/PlayersCard';
import QueuesCard from './components/QueuesCard';
import SessionCard from './components/SessionCard';
import SettingsCard from './components/SettingsCard';
import Toast from './components/Toast';
import { useStore } from './state/store';

/** Cmd/Ctrl+Z undoes the last change, except while typing in a field. */
function useUndoShortcut(): void {
  const { dispatch } = useStore();
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isUndo = (e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z';
      if (!isUndo) return;
      const tag = e.target instanceof Element ? e.target.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      dispatch({ type: 'UNDO' });
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [dispatch]);
}

export default function App() {
  const [pastSessionsOpen, setPastSessionsOpen] = useState(false);
  useUndoShortcut();

  return (
    <div className="app">
      <header>
        <h1>Pickleball Queue</h1>
        <p>Add players, run doubles games, let the queue sort itself out.</p>
      </header>

      <SessionCard onOpenPast={() => setPastSessionsOpen(true)} />

      <div className="grid">
        <div>
          <PlayersCard />
          <SettingsCard />
          <GameHistoryCard />
        </div>
        <div>
          <NextUpBar />
          <div className="card">
            <h2>Courts</h2>
            <CourtsGrid />
          </div>
          <QueuesCard />
        </div>
      </div>

      <LeaderboardCard />

      <Toast />

      {pastSessionsOpen && <PastSessionsModal onClose={() => setPastSessionsOpen(false)} />}
    </div>
  );
}
