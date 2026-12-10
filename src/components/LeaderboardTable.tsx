import { computeLeaderboard, formatWinRate } from '../game/leaderboard';
import type { Player } from '../types';

export default function LeaderboardTable({ players }: { players: readonly Player[] }) {
  const rows = computeLeaderboard(players);
  // Sit-outs are only counted in round robin, so the column appears once there are some.
  const showSitOuts = rows.some((row) => row.sitOuts > 0);
  return (
    <table className="leaderboard-table">
      <thead>
        <tr>
          <th>#</th>
          <th>Name</th>
          <th className="num">W</th>
          <th className="num">L</th>
          <th className="num">GP</th>
          <th className="num">Win%</th>
          <th className="num">Streak</th>
          {showSitOuts && <th className="num" title="Round robin rounds sat out">Sat out</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={row.id} className={i < 3 ? `top-${i + 1}` : ''}>
            <td>{i + 1}</td>
            <td>{row.name}</td>
            <td className="num">{row.wins}</td>
            <td className="num">{row.losses}</td>
            <td className="num">{row.games}</td>
            <td className="num">{formatWinRate(row)}</td>
            <td className="num">{row.bestStreak}</td>
            {showSitOuts && <td className="num">{row.sitOuts}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
