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

// ---- Game scores ----

export const MAX_SCORE = 99;

// Parses a typed score. Returns a whole number 0..MAX_SCORE, or null if the
// text is blank or isn't a valid score.
export function parseScore(text) {
  const raw = String(text ?? '').trim();
  if (!/^\d{1,2}$/.test(raw)) return null;
  const n = Number(raw);
  return n <= MAX_SCORE ? n : null;
}

// True when a history entry has a recorded score.
export function hasScore(game) {
  return game != null && game.winnerScore != null && game.loserScore != null;
}

// "11–7" for a history entry, or '' when no score was recorded.
export function formatScore(game, separator = '–') {
  return hasScore(game) ? `${game.winnerScore}${separator}${game.loserScore}` : '';
}

export const MIN_COURTS = 1;
export const MAX_COURTS = 6;

// Below this many players, winners/losers brackets leave courts idle between
// games (a bracket needs four people before it can play).
export function tooFewForBrackets(players, numCourts) {
  return players.length < 4 * numCourts + 4;
}

// Queue type chosen in Settings.
//  - 'winnersStay': one line; winners stay on and split, out after 2 wins in a row.
//  - 'brackets': winners play winners, losers play losers.
//  - 'roundRobin': everyone rotates off after each game and partners mix.
export const QUEUE_TYPE_WINNERS_STAY = 'winnersStay';
export const QUEUE_TYPE_BRACKETS = 'brackets';
export const QUEUE_TYPE_ROUND_ROBIN = 'roundRobin';
export const QUEUE_TYPES = [QUEUE_TYPE_WINNERS_STAY, QUEUE_TYPE_BRACKETS, QUEUE_TYPE_ROUND_ROBIN];

// Returns the session's queue type as one of QUEUE_TYPES. Sessions saved before
// the type was a setting (when it was picked automatically from the number of
// players) resolve to whichever rules they were already playing under.
export function resolveQueueType(state) {
  if (QUEUE_TYPES.includes(state.queueType)) return state.queueType;
  return tooFewForBrackets(state.players || [], state.numCourts)
    ? QUEUE_TYPE_WINNERS_STAY
    : QUEUE_TYPE_BRACKETS;
}

// The rules in force: 'single' (winners stay) | 'brackets' | 'roundRobin'.
export function getQueueMode(state) {
  const type = resolveQueueType(state);
  if (type === QUEUE_TYPE_ROUND_ROBIN) return 'roundRobin';
  return type === QUEUE_TYPE_BRACKETS ? 'brackets' : 'single';
}

// True when everyone waits in one line (winners stay and round robin).
export function usesSingleLine(state) {
  return getQueueMode(state) !== 'brackets';
}

// ---- Fixed pairs ----
// Two players can be linked as a fixed pair (each player's `pairedWith` holds
// the other's id) so they are always on the same team.

// Map of id -> partner id for every player in a valid two-way link.
export function fixedPartners(players) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const partners = new Map();
  for (const p of players) {
    const partner = p.pairedWith ? byId.get(p.pairedWith) : null;
    if (partner && partner.id !== p.id && partner.pairedWith === p.id) partners.set(p.id, partner.id);
  }
  return partners;
}

// Reorders a line so each fixed pair stands together, at the place of whichever
// partner was further ahead.
export function keepPairsTogether(line, partners) {
  const inLine = new Set(line);
  const placed = new Set();
  const out = [];
  for (const id of line) {
    if (placed.has(id)) continue;
    out.push(id);
    placed.add(id);
    const partner = partners.get(id);
    if (partner != null && inLine.has(partner) && !placed.has(partner)) {
      out.push(partner);
      placed.add(partner);
    }
  }
  return out;
}

// The earliest `size` players in `line` that keep fixed pairs whole: a pair is
// taken together or not at all, so someone further back may be taken ahead of a
// pair that doesn't fit. Returns null if no such group exists.
export function takeFromLine(line, size, partners) {
  const inLine = new Set(line);
  const seen = new Set();
  const units = [];
  for (const id of line) {
    if (seen.has(id)) continue;
    seen.add(id);
    const partner = partners.get(id);
    if (partner != null && inLine.has(partner) && !seen.has(partner)) {
      seen.add(partner);
      units.push([id, partner]);
    } else {
      units.push([id]);
    }
  }
  const pick = (i, remaining) => {
    if (remaining === 0) return [];
    if (i >= units.length) return null;
    if (units[i].length <= remaining) {
      const rest = pick(i + 1, remaining - units[i].length);
      if (rest) return [...units[i], ...rest];
    }
    return pick(i + 1, remaining);
  };
  return pick(0, size);
}

// The ways to split four players into two teams ([a0,a1,b0,b1]) that keep every
// fixed pair among them on the same team.
export function teamArrangements(four, partners) {
  const [a, b, c, d] = four;
  const all = [
    [a, b, c, d],
    [a, c, b, d],
    [a, d, b, c],
  ];
  const together = (arr) =>
    arr.every((id, i) => {
      const partner = partners.get(id);
      if (partner == null || !arr.includes(partner)) return true;
      return arr[i < 2 ? 1 - i : 5 - i] === partner;
    });
  const valid = all.filter(together);
  return valid.length > 0 ? valid : all;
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
// Fixed pairs are kept whole. Deterministic, so the UI can show exactly who is
// up next.
export function pickRoundRobinFour(waiting, pairings, partners = new Map()) {
  if (waiting.length < 4) return null;
  const inLine = new Set(waiting);
  const keepsPairs = (group) =>
    group.every((id) => {
      const partner = partners.get(id);
      return partner == null || !inLine.has(partner) || group.includes(partner);
    });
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
        if (!keepsPairs(group)) continue;
        let score = 0;
        for (let x = 0; x < 4; x++) for (let y = x + 1; y < 4; y++) score += met(group[x], group[y]);
        if (score < bestScore) {
          bestScore = score;
          best = group;
        }
      }
    }
  }
  // Nothing near the front keeps the pairs whole — take the earliest group that does.
  return best || takeFromLine(waiting, 4, partners);
}
