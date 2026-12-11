import { useStore } from '../state/store';
import Modal from './Modal';

/** How many round robin rounds each player has sat out, most first. */
export default function SitOutsModal({ onClose }: { onClose: () => void }) {
  const { players } = useStore().state;
  const rows = [...players].sort((a, b) => b.sitOuts - a.sitOuts || a.name.localeCompare(b.name));

  return (
    <Modal title="Sat out" onClose={onClose} narrow>
      <p className="sit-outs-hint">
        Rounds each player has sat out in round robin. The queue shares sitting out around, so
        these stay close to each other.
      </p>
      {rows.length === 0 ? (
        <div className="empty-state" style={{ padding: 8 }}>No players added yet</div>
      ) : (
        <table className="leaderboard-table sit-outs-table">
          <thead>
            <tr>
              <th>Name</th>
              <th className="num">Sat out</th>
              <th className="num" title="Games played">GP</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((player) => (
              <tr key={player.id}>
                <td>
                  {player.name}
                  {player.resting && <span className="sit-outs-resting">resting</span>}
                </td>
                <td className="num sit-outs-count">{player.sitOuts}</td>
                <td className="num">{player.gamesPlayed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Modal>
  );
}
