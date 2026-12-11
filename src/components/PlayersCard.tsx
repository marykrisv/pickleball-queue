import { useState } from 'react';
import { courtOf } from '../game/courts';
import { fixedPartners } from '../game/fixedPairs';
import { findPlayer, MAX_NAME_LENGTH } from '../game/players';
import { useStore } from '../state/store';
import type { PlayerId } from '../types';
import PlayerRow from './PlayerRow';
import SitOutsModal from './SitOutsModal';

export default function PlayersCard() {
  const { state, dispatch } = useStore();
  const { players } = state;
  const [name, setName] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  // The player whose "pair with…" picker is open, if any.
  const [pickingPartnerFor, setPickingPartnerFor] = useState<PlayerId | null>(null);
  const [sitOutsOpen, setSitOutsOpen] = useState(false);
  // Sit-outs are counted in round robin, where the queue chooses who sits out.
  const hasSitOuts = state.queueType === 'roundRobin' || players.some((p) => p.sitOuts > 0);

  const partners = fixedPartners(players);
  const isOnCourt = (id: PlayerId) => courtOf(state.courts, id) != null;
  // Resting players can't be paired: sitting out ends a pair.
  const canBePaired = players.filter((player) => !partners.has(player.id) && !player.resting);

  const addPlayer = () => {
    if (!name.trim()) return;
    dispatch({ type: 'ADD_PLAYER', name });
    setName('');
  };

  const addBulk = () => {
    if (!bulkText.trim()) return;
    dispatch({ type: 'BULK_ADD_PLAYERS', text: bulkText });
    setBulkText('');
  };

  const clearAll = () => {
    if (!window.confirm('Remove all players and clear all state?')) return;
    dispatch({ type: 'CLEAR_ALL' });
  };

  return (
    <div className="card">
      <h2>
        Players <span className="pill">{players.length}</span>
      </h2>
      <div className="add-row">
        <input
          type="text"
          placeholder="Player name"
          autoComplete="off"
          maxLength={MAX_NAME_LENGTH}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') addPlayer();
          }}
        />
        <button className="btn-primary" onClick={addPlayer}>Add</button>
      </div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
        <button className="btn-ghost" style={{ flex: 1 }} onClick={() => setBulkOpen(!bulkOpen)}>
          Bulk add
        </button>
        <button className="btn-ghost" style={{ flex: 1 }} onClick={clearAll}>
          Clear all
        </button>
        {hasSitOuts && (
          <button
            className="btn-ghost"
            style={{ flex: 1 }}
            onClick={() => setSitOutsOpen(true)}
            title="How many rounds each player has sat out"
          >
            Sat out
          </button>
        )}
      </div>
      {bulkOpen && (
        <>
          <textarea
            placeholder="Paste names, one per line, then click Add All"
            rows={4}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            style={{ marginBottom: 8 }}
          />
          <button
            className="btn-primary"
            onClick={addBulk}
            style={{ width: '100%', marginBottom: 10 }}
          >
            Add All
          </button>
        </>
      )}

      {players.length === 0 ? (
        <div className="player-list-empty">No players added yet</div>
      ) : (
        <ul className="player-list">
          {players.map((player) => {
            const partnerId = partners.get(player.id);
            return (
              <PlayerRow
                key={player.id}
                player={player}
                partner={partnerId != null ? findPlayer(players, partnerId) : undefined}
                pairCandidates={canBePaired.filter((other) => other.id !== player.id)}
                onCourt={isOnCourt(player.id)}
                pickerOpen={pickingPartnerFor === player.id}
                onPickerToggle={(open) => setPickingPartnerFor(open ? player.id : null)}
              />
            );
          })}
        </ul>
      )}

      {sitOutsOpen && <SitOutsModal onClose={() => setSitOutsOpen(false)} />}
    </div>
  );
}
