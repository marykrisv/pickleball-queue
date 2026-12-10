import { useStore } from '../state/store';
import type { Player } from '../types';
import { plural } from '../util';

interface Props {
  player: Player;
  /** Their fixed partner, if they have one. */
  partner: Player | undefined;
  /** The players they could be paired with. */
  pairCandidates: Player[];
  /** True while they are in a game. */
  onCourt: boolean;
  pickerOpen: boolean;
  onPickerToggle: (open: boolean) => void;
}

export default function PlayerRow({
  player,
  partner,
  pairCandidates,
  onCourt,
  pickerOpen,
  onPickerToggle,
}: Props) {
  const { state, dispatch } = useStore();
  // Sit-outs are counted in round robin, where the queue chooses who sits out.
  const showSitOuts = state.queueType === 'roundRobin' || player.sitOuts > 0;

  let restTitle = 'Rest — remove from queue';
  if (player.resting) restTitle = 'Resume — add back to queue';
  else if (onCourt) restTitle = "Can't rest mid-game — finish the court first";
  else if (partner) restTitle = `Rest — remove from queue and unpair from ${partner.name}`;

  let pairTitle = 'Pair with another player so they always play together';
  if (player.resting) pairTitle = "Resume before pairing — a resting player can't be in a pair";

  return (
    <li className={`player-row${player.resting ? ' player-resting' : ''}`}>
      <span className="player-info">
        <span className="player-name">{player.name}</span>
        <span className="player-stats">
          {player.wins}W-{player.losses}L
        </span>
        {showSitOuts && (
          <span
            className="sit-out-badge"
            title={`Sat out ${player.sitOuts} ${plural(player.sitOuts, 'round')} in round robin`}
          >
            Sat out {player.sitOuts}
          </span>
        )}
        {partner && (
          <span className="pair-badge" title={`Always plays with ${partner.name}`}>
            🔗 {partner.name}
          </span>
        )}
        {player.resting && <span className="resting-badge">💤 Resting</span>}
      </span>

      <span className="player-actions">
        {partner ? (
          <button
            className="pair-toggle paired"
            onClick={() => dispatch({ type: 'UNPAIR_PLAYER', id: player.id })}
            title={`Unpair from ${partner.name}`}
          >
            Unpair
          </button>
        ) : (
          <button
            className="pair-toggle"
            onClick={() => onPickerToggle(!pickerOpen)}
            disabled={player.resting || pairCandidates.length === 0}
            title={pairTitle}
          >
            Pair
          </button>
        )}
        <button
          className="rest-toggle"
          onClick={() => dispatch({ type: 'TOGGLE_PLAYER_REST', id: player.id })}
          disabled={!player.resting && onCourt}
          title={restTitle}
        >
          {player.resting ? 'Resume' : 'Rest'}
        </button>
        <button
          className="remove"
          onClick={() => dispatch({ type: 'REMOVE_PLAYER', id: player.id })}
          title="Remove player"
        >
          ✕
        </button>
      </span>

      {pickerOpen && !partner && (
        <span className="pair-picker">
          <select
            aria-label={`Pair ${player.name} with`}
            value=""
            autoFocus
            onChange={(e) => {
              if (!e.target.value) return;
              dispatch({ type: 'PAIR_PLAYERS', a: player.id, b: e.target.value });
              onPickerToggle(false);
            }}
          >
            <option value="">Always play with…</option>
            {pairCandidates.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>{candidate.name}</option>
            ))}
          </select>
          <button className="btn-ghost" onClick={() => onPickerToggle(false)}>Cancel</button>
        </span>
      )}
    </li>
  );
}
