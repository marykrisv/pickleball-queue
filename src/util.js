// Utility helpers shared across the app.

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function formatDuration(ms) {
  if (ms == null || ms < 0) ms = 0;
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export const todayISO = () => new Date().toISOString().slice(0, 10);

export const MIN_COURTS = 1;
export const MAX_COURTS = 6;

// Threshold for single-line vs bracket mode. Below this, brackets cause idle courts.
export function isSingleLineMode(players, numCourts) {
  return players.length < 4 * numCourts + 4;
}

// Queue type chosen in Settings.
//  - 'auto': winners/losers brackets, or king of the court when there are too
//    few players for brackets (decided by isSingleLineMode).
//  - 'roundRobin': everyone rotates off after each game and partners mix.
export const QUEUE_TYPE_AUTO = 'auto';
export const QUEUE_TYPE_ROUND_ROBIN = 'roundRobin';

// The rules actually in force right now: 'roundRobin' | 'single' | 'brackets'.
export function getQueueMode(state) {
  if (state.queueType === QUEUE_TYPE_ROUND_ROBIN) return 'roundRobin';
  return isSingleLineMode(state.players, state.numCourts) ? 'single' : 'brackets';
}

// True when everyone waits in one line (king of the court and round robin).
export function usesSingleLine(state) {
  return getQueueMode(state) !== 'brackets';
}

// ---- Round robin helpers ----

const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

// How often two players have been partners / opponents this round.
export function pairStats(pairings, a, b) {
  return (pairings && pairings[pairKey(a, b)]) || { partner: 0, opponent: 0 };
}

// Returns a new pairings map with one finished game added.
export function recordPairings(pairings, teamA, teamB) {
  const next = { ...(pairings || {}) };
  const bump = (a, b, field) => {
    const key = pairKey(a, b);
    const cur = next[key] || { partner: 0, opponent: 0 };
    next[key] = { ...cur, [field]: cur[field] + 1 };
  };
  bump(teamA[0], teamA[1], 'partner');
  bump(teamB[0], teamB[1], 'partner');
  for (const a of teamA) for (const b of teamB) bump(a, b, 'opponent');
  return next;
}

// Round robin only: true when the only people in line are a foursome that just
// came off a court together while another court is still playing. Putting them
// straight back on would mean the same four play each other all session, so the
// court waits for the next game to finish and the two groups are mixed.
export function roundRobinHold(state) {
  if (getQueueMode(state) !== 'roundRobin') return false;
  if (state.waiting.length !== 4) return false;
  const lastGameOf = state.lastGameOf || {};
  const game = lastGameOf[state.waiting[0]];
  if (game == null || !state.waiting.every((id) => lastGameOf[id] === game)) return false;
  return state.courts.some((c) => c.teamA);
}

// How far past the first four in line round robin may look to avoid repeats.
const ROUND_ROBIN_LOOKAHEAD = 2;

// Picks the next four for a round robin court, or null if fewer than 4 are in
// line. The first in line always plays; the other three come from the next few
// in line, choosing the group that has shared a court the least. Ties go to
// whoever is nearest the front, so with no history it is simply the first four.
// Deterministic, so the UI can show exactly who is up next.
export function pickRoundRobinFour(waiting, pairings) {
  if (waiting.length < 4) return null;
  const [anchor, ...rest] = waiting.slice(0, 4 + ROUND_ROBIN_LOOKAHEAD);
  const met = (a, b) => {
    const s = pairStats(pairings, a, b);
    return s.partner + s.opponent;
  };
  let best = null;
  let bestScore = Infinity;
  for (let i = 0; i < rest.length - 2; i++) {
    for (let j = i + 1; j < rest.length - 1; j++) {
      for (let k = j + 1; k < rest.length; k++) {
        const group = [anchor, rest[i], rest[j], rest[k]];
        let score = 0;
        for (let x = 0; x < 4; x++) for (let y = x + 1; y < 4; y++) score += met(group[x], group[y]);
        if (score < bestScore) {
          bestScore = score;
          best = group;
        }
      }
    }
  }
  return best;
}
