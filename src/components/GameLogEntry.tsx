import { hasScore } from '../game/scores';
import type { GameRecord } from '../types';
import { formatDuration, formatTimeOfDay } from '../util';

interface Props {
  game: GameRecord;
  /** The game's place in the session, shown as "#3" when given. */
  number?: number;
}

/** One finished game: where and when it was played, who won and the score. */
export default function GameLogEntry({ game, number }: Props) {
  const scored = hasScore(game);
  return (
    <div className="history-entry">
      <div className="meta">
        {number != null && `#${number} • `}
        Court {game.court} • {game.source || 'mixed'} • {formatTimeOfDay(game.time)}
        {game.durationMs != null && (
          <span className="duration">⏱ {formatDuration(game.durationMs)}</span>
        )}
      </div>
      <div className="result-row">
        <span className="winner">✓ {game.winners.join(' & ')}</span>
        {scored && <span className="score winner">{game.winnerScore}</span>}
      </div>
      <div className="result-row">
        <span className="loser">✗ {game.losers.join(' & ')}</span>
        {scored && <span className="score loser">{game.loserScore}</span>}
      </div>
    </div>
  );
}
