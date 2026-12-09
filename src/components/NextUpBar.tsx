import { isPlaying } from '../game/courts';
import { fixedPartners, waitingForPartner } from '../game/fixedPairs';
import { getNextBracket } from '../game/lines';
import { roundRobinHold } from '../game/roundRobin';
import { useStore } from '../state/store';
import type { AppState, QueueType } from '../types';
import UndoButton from './UndoButton';

const MODE_BADGES: Record<QueueType, { className: string; label: string }> = {
  roundRobin: { className: 'round-robin', label: 'Round Robin Mode' },
  winnersStay: { className: 'single', label: 'Winners Stay Mode' },
  brackets: { className: 'brackets', label: 'W/L Brackets Mode' },
};

const RULES_NOTE: Partial<Record<QueueType, string>> = {
  winnersStay: 'Winners stay & split, out after 2-game streak',
  roundRobin: 'All four rotate off after each game, partners mix',
};

interface NextUp {
  name: string;
  detail: string;
  /** True when this group goes straight onto a free court once four are ready. */
  autoFills?: boolean;
}

/** Who goes on the next free court. */
function getNextUp(state: AppState): NextUp {
  // Someone paired mid-game holds their place in line until their partner's game ends.
  const held = waitingForPartner(fixedPartners(state.players), state.courts);
  const waiting = state.waiting.filter((id) => !held.has(id)).length;
  const heldInLine = state.waiting.length - waiting;

  if (roundRobinHold(state)) {
    return {
      name: 'Mixing with the next court',
      detail: 'The four in line just played together — waiting for another court to finish',
    };
  }

  if (state.queueType !== 'brackets') {
    if (waiting >= 4) return { name: 'Waiting line', detail: `${waiting} in line`, autoFills: true };
    if (state.waiting.length === 0) return { name: 'No one queued', detail: '' };
    const partnerNote = heldInLine > 0 ? `, ${heldInLine} more waiting for a partner` : '';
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

export default function NextUpBar() {
  const { state } = useStore();
  const label = state.queueType === 'brackets' ? 'Next bracket up' : 'Next up';

  if (!state.started) {
    return (
      <div className="next-up">
        <div>
          <div className="next-up-label">{label}</div>
          <div className="next-up-value">Add players to get started</div>
        </div>
        <UndoButton style={{ marginLeft: 'auto' }} />
      </div>
    );
  }

  const nextUp = getNextUp(state);
  const hasFreeCourt = state.courts.some((court) => !isPlaying(court));
  const queueDetail =
    nextUp.autoFills && hasFreeCourt
      ? `${nextUp.detail} — auto-fills as soon as 4 are ready`
      : nextUp.detail;
  const rulesNote = roundRobinHold(state) ? undefined : RULES_NOTE[state.queueType];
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
