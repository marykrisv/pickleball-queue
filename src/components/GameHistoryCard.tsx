import { useStore } from '../state/store';
import GameLogEntry from './GameLogEntry';

const MAX_SHOWN = 30;

export default function GameHistoryCard() {
  const { history } = useStore().state;

  return (
    <div className="card">
      <h2>
        Game History <span className="pill">{history.length}</span>
      </h2>
      {history.length === 0 ? (
        <div className="empty-state" style={{ padding: 8 }}>No games played yet</div>
      ) : (
        <div className="history">
          {history.slice(0, MAX_SHOWN).map((game, i) => (
            <GameLogEntry key={i} game={game} />
          ))}
        </div>
      )}
    </div>
  );
}
