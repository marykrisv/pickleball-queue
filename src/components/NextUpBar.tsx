import { isPlaying } from '../game/courts';
import { heldInLine } from '../game/fillCourts';
import { getNextBracket } from '../game/lines';
import { fixedPartners } from '../game/fixedPairs';
import { GROUP_SIZE, groupMatchup, groupSize, isFull } from '../game/lineUp';
import { MIN_PLAYERS_TO_START, playerName } from '../game/players';
import { courtDoneThisRound, waitingForRound } from '../game/roundRobin';
import { useStore } from '../state/store';
import type { AppState, PlayerId, QueueType } from '../types';
import UndoButton from './UndoButton';

const MODE_BADGES: Record<QueueType, { className: string; label: string }> = {
  roundRobin: { className: 'round-robin', label: 'Round Robin Mode' },
  winnersStay: { className: 'single', label: 'Winners Stay Mode' },
  brackets: { className: 'brackets', label: 'W/L Brackets Mode' },
  lineUp: { className: 'line-up', label: 'Line Up Mode' },
};

const RULES_NOTE: Partial<Record<QueueType, string>> = {
  winnersStay: 'Winners stay & split, out after 2-game streak',
  roundRobin: 'Courts finish the round, then everyone is mixed for the next games',
};

interface NextUp {
  name: string;
  detail: string;
  /** True when this group goes straight onto a free court once four are ready. */
  autoFills?: boolean;
  /** True when the detail already explains the rules, so the usual note isn't needed. */
  explainsRules?: boolean;
}

/** Who goes on the next free court. */
function getNextUp(state: AppState): NextUp {
  if (state.queueType === 'lineUp') return nextLineUp(state);

  // Some people in line can't go on yet: round robin waits for every court to
  // finish, and someone paired mid-game waits for their partner's game to end.
  const held = heldInLine(state);
  const waiting = state.waiting.filter((id) => !held.has(id)).length;
  const forRound = waitingForRound(state).size;
  const forPartner = state.waiting.length - waiting - forRound;

  if (forRound > 0 && waiting < 4) {
    return {
      name: 'Waiting for the round to finish',
      detail: 'New games start once every court has finished, so players from different courts mix',
      explainsRules: true,
    };
  }

  if (state.queueType !== 'brackets') {
    if (waiting >= 4) return { name: 'Waiting line', detail: `${waiting} in line`, autoFills: true };
    if (state.waiting.length === 0) return { name: 'No one queued', detail: '' };
    const partnerNote = forPartner > 0 ? `, ${forPartner} more waiting for a partner` : '';
    return { name: 'Waiting for more...', detail: `${waiting} in line — need 4${partnerNote}` };
  }

  if (waiting >= 4) return { name: 'Initial', detail: `${waiting} players waiting`, autoFills: true };
  const winners = state.winnersQueue.length;
  const losers = state.losersQueue.length;
  if (winners + losers + waiting === 0) return { name: 'No one queued', detail: '' };

  const bracket = getNextBracket(winners, losers, state.nextBracket);
  const name = bracket === 'winners' ? 'Winners bracket' : 'Losers bracket';
  const inBracket = bracket === 'winners' ? winners : losers;
  const detail = inBracket >= 4 ? `${inBracket} ready` : `${inBracket + waiting} queued — need 4`;
  return { name, detail, autoFills: true };
}

/** Line-up mode: the first group of four waiting for a court, or what the line still needs. */
function nextLineUp(state: AppState): NextUp {
  const note = 'A group of four goes on the next free court';
  const { groups } = state;
  if (groups.length === 0) {
    return { name: 'No one lined up', detail: 'Line up a name from the waitlist to start a group' };
  }
  const ready = groups.filter(isFull);
  if (ready.length === 0) {
    const missing = GROUP_SIZE - groupSize(groups[0]);
    return { name: 'Waiting for a group of four', detail: `The first group needs ${missing} more • ${note}` };
  }
  const partners = fixedPartners(state.players);
  const { teamA, teamB } = groupMatchup(ready[0], partners);
  const team = (ids: readonly PlayerId[]) => ids.map((id) => playerName(state.players, id)).join(' & ');
  const names = `${team(teamA)} vs ${team(teamB)}`;
  const others = ready.length > 1 ? ` • ${ready.length - 1} more ready behind them` : '';
  return { name: names, detail: `On the next free court${others}` };
}

export default function NextUpBar() {
  const { state } = useStore();
  const label = state.queueType === 'brackets' ? 'Next bracket up' : 'Next up';

  if (!state.started) {
    return (
      <div className="next-up">
        <div>
          <div className="next-up-label">{label}</div>
          <div className="next-up-value">
            {state.players.length >= MIN_PLAYERS_TO_START
              ? 'Press "Start Games" to begin'
              : 'Add players to get started'}
          </div>
        </div>
        <UndoButton style={{ marginLeft: 'auto' }} />
      </div>
    );
  }

  const nextUp = getNextUp(state);
  // A round robin court that has had its game this round isn't free until the round ends.
  const hasFreeCourt = state.courts.some(
    (court) => !isPlaying(court) && !courtDoneThisRound(state, court.id)
  );
  const queueDetail =
    nextUp.autoFills && hasFreeCourt
      ? `${nextUp.detail} — auto-fills as soon as 4 are ready`
      : nextUp.detail;
  const rulesNote = nextUp.explainsRules ? undefined : RULES_NOTE[state.queueType];
  const badge = MODE_BADGES[state.queueType];

  return (
    <div className="next-up">
      <div>
        <div className="next-up-label">{label}</div>
        <div className="next-up-value">{nextUp.name}</div>
      </div>
      <div className="next-up-detail">{[queueDetail, rulesNote].filter(Boolean).join(' • ')}</div>
      <span className={`mode-badge ${badge.className}`}>{badge.label}</span>
      <UndoButton />
    </div>
  );
}
