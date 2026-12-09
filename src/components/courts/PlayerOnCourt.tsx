import { courtOf } from '../../game/courts';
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
  const court = courtOf(state.courts, id);
  // Two paired mid-game finish the game they are in before joining up.
  const withPartner =
    partnerId != null &&
    court != null &&
    [court.teamA, court.teamB].some((team) => team.includes(id) && team.includes(partnerId));
  // Streaks only matter under winners-stay rules.
  const onStreak = state.queueType === 'winnersStay' && player.consecutiveWins >= 1;
  const outNext = player.consecutiveWins >= STREAK_LIMIT;

  return (
    <>
      {player.name}
      {partnerId != null && (
        <span
          className="pair-mark on-court"
          title={
            withPartner
              ? `Always plays with ${playerName(state.players, partnerId)}`
              : `Plays with ${playerName(state.players, partnerId)} from the next game`
          }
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
