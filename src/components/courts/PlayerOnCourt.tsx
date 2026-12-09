import { fixedPartners } from '../../game/fixedPairs';
import { findPlayer, playerName } from '../../game/players';
import { STREAK_LIMIT } from '../../game/winnersStay';
import { useStore } from '../../state/store';
import type { PlayerId } from '../../types';

/** A player's name on a court, with their fixed-pair and win-streak markers. */
export default function PlayerOnCourt({ id }: { id: PlayerId }) {
  const { state } = useStore();
  const player = findPlayer(state.players, id);
  if (!player) return <>?</>;

  const partnerId = fixedPartners(state.players).get(id);
  // Streaks only matter under winners-stay rules.
  const onStreak = state.queueType === 'winnersStay' && player.consecutiveWins >= 1;
  const outNext = player.consecutiveWins >= STREAK_LIMIT;

  return (
    <>
      {player.name}
      {partnerId != null && (
        <span
          className="pair-mark on-court"
          title={`Always plays with ${playerName(state.players, partnerId)}`}
        >
          🔗
        </span>
      )}
      {onStreak && (
        <span
          className="streak"
          title={outNext ? `On a ${STREAK_LIMIT}-game streak — out next` : 'Won last game'}
        >
          {outNext ? '🔥🔥' : '🔥'}
        </span>
      )}
    </>
  );
}
