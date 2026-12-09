import React, { createContext, useContext, useEffect, useReducer, useRef } from 'react';
import {
  uid,
  shuffle,
  todayISO,
  MIN_COURTS,
  MAX_COURTS,
  QUEUE_TYPE_WINNERS_STAY,
  QUEUE_TYPES,
  resolveQueueType,
  getQueueMode,
  usesSingleLine,
  pairStats,
  recordPairings,
  pickRoundRobinFour,
  roundRobinHold,
  MAX_SCORE,
  fixedPartners,
  keepPairsTogether,
  takeFromLine,
  teamArrangements,
} from './util.js';

// ============================================================
// State shape
// ============================================================
function initialState() {
  return {
    sessionName: 'Pickleball Session',
    sessionDate: todayISO(),
    players: [],          // {id, name, wins, losses, gamesPlayed, consecutiveWins, bestStreak, resting}
    waiting: [],          // ids that haven't played yet (or all in single-line mode)
    winnersQueue: [],
    losersQueue: [],
    courts: [],           // {id, teamA, teamB, source, startTime}
    numCourts: 2,
    queueType: QUEUE_TYPE_WINNERS_STAY, // 'winnersStay' | 'brackets' | 'roundRobin'
    pairings: {},         // "idA|idB" -> {partner, opponent} counts, used to mix round robin games
    lastGameOf: {},       // playerId -> number of the last game they finished this round
    history: [],          // {court, winners:[names], losers:[names], source, time, durationMs}
    started: false,
    nextBracket: 'winners', // alternates 'winners' -> 'losers' -> 'winners' as bracket courts fill
    undoStack: [],        // [{data: snapshotState, label}]
    toast: null,          // {msg, ts}
  };
}

const MAX_UNDO = 30;

// ============================================================
// Persistence keys
// ============================================================
const LIVE_STATE_KEY = 'pickleball_live_state_v1';
export const SESSIONS_KEY = 'pickleball_sessions_v1';

function loadLiveState() {
  try {
    const raw = localStorage.getItem(LIVE_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    // Revive Date strings on history entries
    if (Array.isArray(parsed.history)) {
      parsed.history.forEach((h) => {
        if (typeof h.time === 'string') h.time = new Date(h.time);
      });
    }
    // Backfill any missing per-player fields
    if (Array.isArray(parsed.players)) {
      parsed.players.forEach((p) => {
        if (p.consecutiveWins == null) p.consecutiveWins = 0;
        if (p.bestStreak == null) p.bestStreak = 0;
        if (p.resting == null) p.resting = false;
      });
    }
    if (parsed.nextBracket !== 'winners' && parsed.nextBracket !== 'losers') {
      parsed.nextBracket = 'winners';
    }
    // Drop undoStack and toast on reload — both are session-local
    delete parsed.undoStack;
    delete parsed.toast;
    return parsed;
  } catch {
    return null;
  }
}

function saveLiveState(state) {
  try {
    const { undoStack, toast, ...rest } = state;
    localStorage.setItem(LIVE_STATE_KEY, JSON.stringify(rest));
  } catch {}
}

export function loadArchivedSessions() {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveArchivedSessions(sessions) {
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
    return true;
  } catch {
    return false;
  }
}

// ============================================================
// Helpers used by the reducer
// ============================================================

// Returns which bracket will fill the next court, given the current `nextBracket`
// preference. Alternates 'winners' -> 'losers' -> 'winners' as courts fill.
// Falls back to the other bracket if the intended one isn't ready (< 4 players).
export function getNextBracket(winnersLen, losersLen, nextBracket = 'winners') {
  const intended = nextBracket === 'losers' ? 'losers' : 'winners';
  const other = intended === 'winners' ? 'losers' : 'winners';
  const intendedLen = intended === 'winners' ? winnersLen : losersLen;
  const otherLen = other === 'winners' ? winnersLen : losersLen;
  if (intendedLen >= 4) return intended;
  if (otherLen >= 4) return other;
  // Neither has 4 yet — keep showing the intended bracket so the UI reflects the
  // upcoming alternation rather than swapping based on transient counts.
  return intended;
}

// In bracket mode, if waiting has < 4 players they can't fill a court alone.
// Move them into the bracket queue that's next up to play.
function distributeWaitingToBrackets(state) {
  if (!state.started) return state;
  if (usesSingleLine(state)) return state;
  if (state.waiting.length === 0 || state.waiting.length >= 4) return state;

  const target = getNextBracket(state.winnersQueue.length, state.losersQueue.length, state.nextBracket);
  if (target === 'losers') {
    return { ...state, losersQueue: [...state.losersQueue, ...state.waiting], waiting: [] };
  }
  return { ...state, winnersQueue: [...state.winnersQueue, ...state.waiting], waiting: [] };
}
function setupCourts(courts, desired) {
  const existing = courts.slice(0, desired);
  while (existing.length < desired) {
    existing.push({ id: existing.length + 1, teamA: null, teamB: null, source: null, startTime: null });
  }
  return existing.map((c, i) => ({ ...c, id: i + 1 }));
}

// Grow or shrink the court list without losing anyone. When shrinking, a game
// in progress on a removed court moves to an empty remaining court if there is
// one; otherwise its players are returned in `displaced` so the caller can put
// them back in line.
function resizeCourts(courts, desired) {
  const kept = courts.slice(0, desired).map((c) => ({ ...c }));
  const displaced = [];
  for (const removed of courts.slice(desired)) {
    if (!removed.teamA) continue;
    const free = kept.find((c) => !c.teamA);
    if (free) {
      free.teamA = removed.teamA;
      free.teamB = removed.teamB;
      free.source = removed.source;
      free.startTime = removed.startTime;
    } else {
      displaced.push(...removed.teamA, ...removed.teamB);
    }
  }
  return { courts: setupCourts(kept, desired), displaced };
}

function snapshotState(state, label) {
  const { undoStack, toast, ...rest } = state;
  const next = [...undoStack, { data: structuredClone(rest), label: label || 'change' }];
  if (next.length > MAX_UNDO) next.shift();
  return next;
}

// Given 4 player IDs, return them reordered as [a0,a1,b0,b1] so that
// teamA=[a0,a1] and teamB=[b0,b1] minimise previous-partner conflicts.
// Fixed pairs always stay on the same team.
function splitFromPartners(picked, players) {
  const lastPartnerOf = {};
  for (const p of players) {
    if (p.lastPartner) lastPartnerOf[p.id] = p.lastPartner;
  }
  const arrangements = teamArrangements(picked, fixedPartners(players));
  const wasPartner = (x, y) => lastPartnerOf[x] === y || lastPartnerOf[y] === x;
  const scored = arrangements.map((arr) => ({
    arr,
    score: (wasPartner(arr[0], arr[1]) ? 1 : 0) + (wasPartner(arr[2], arr[3]) ? 1 : 0),
  }));
  const min = Math.min(...scored.map((s) => s.score));
  const best = scored.filter((s) => s.score === min);
  return best[Math.floor(Math.random() * best.length)].arr;
}

// Round robin: of the three ways to split four players into two teams, use the
// one whose partners have teamed up least; among equals, the one whose
// opponents have faced each other least. Returns [a0,a1,b0,b1].
function splitForRoundRobin(picked, pairings, partners) {
  const arrangements = teamArrangements(picked, partners);
  const partnered = (x, y) => pairStats(pairings, x, y).partner;
  const opposed = (x, y) => pairStats(pairings, x, y).opponent;
  const scored = arrangements.map((arr) => ({
    arr,
    partners: partnered(arr[0], arr[1]) + partnered(arr[2], arr[3]),
    opponents:
      opposed(arr[0], arr[2]) + opposed(arr[0], arr[3]) + opposed(arr[1], arr[2]) + opposed(arr[1], arr[3]),
  }));
  const minPartners = Math.min(...scored.map((s) => s.partners));
  const fewestPartners = scored.filter((s) => s.partners === minPartners);
  const minOpponents = Math.min(...fewestPartners.map((s) => s.opponents));
  const best = fewestPartners.filter((s) => s.opponents === minOpponents);
  return best[Math.floor(Math.random() * best.length)].arr;
}

// Try to fill one court. Returns { court, ...sideEffects } or null if no fill possible.
function tryFillCourt(state, court) {
  if (court.teamA) return null;
  const mode = getQueueMode(state);
  const single = mode === 'single';
  let source, picked;
  let waiting = state.waiting;
  let winnersQueue = state.winnersQueue;
  let losersQueue = state.losersQueue;
  let nextBracket = state.nextBracket || 'winners';
  // Fixed pairs are taken from a line together or not at all.
  const partners = fixedPartners(state.players);
  const without = (line, ids) => line.filter((id) => !ids.includes(id));

  if (mode === 'roundRobin') {
    if (roundRobinHold(state)) return null;
    picked = pickRoundRobinFour(waiting, state.pairings, partners);
    if (!picked) return null;
    source = 'round-robin';
    waiting = without(waiting, picked);
  } else if (single) {
    picked = takeFromLine(waiting, 4, partners);
    if (!picked) return null;
    source = 'waiting';
    waiting = without(waiting, picked);
  } else if (waiting.length >= 4 && takeFromLine(waiting, 4, partners)) {
    source = 'initial';
    picked = takeFromLine(waiting, 4, partners);
    waiting = without(waiting, picked);
  } else {
    // Bracket mode: alternate winners <-> losers via `nextBracket`.
    const intended = nextBracket === 'losers' ? 'losers' : 'winners';
    const other = intended === 'winners' ? 'losers' : 'winners';
    const intendedQ = intended === 'winners' ? winnersQueue : losersQueue;
    const otherQ = other === 'winners' ? winnersQueue : losersQueue;

    const fromIntended = takeFromLine(intendedQ, 4, partners);
    const fromOther = fromIntended ? null : takeFromLine(otherQ, 4, partners);
    if (fromIntended) {
      source = intended;
      picked = fromIntended;
      if (intended === 'winners') winnersQueue = without(winnersQueue, picked);
      else losersQueue = without(losersQueue, picked);
      // Successfully filled from intended — flip the indicator.
      nextBracket = other;
    } else if (fromOther) {
      // Intended bracket isn't ready; fall back to the other so the court doesn't sit idle.
      // Don't flip — next time we still want to try the originally intended bracket first.
      source = other;
      picked = fromOther;
      if (other === 'winners') winnersQueue = without(winnersQueue, picked);
      else losersQueue = without(losersQueue, picked);
    } else {
      return null;
    }
  }

  const ordered =
    mode === 'roundRobin'
      ? splitForRoundRobin(picked, state.pairings, partners)
      : splitFromPartners(shuffle(picked), state.players);
  const newCourt = {
    ...court,
    teamA: [ordered[0], ordered[1]],
    teamB: [ordered[2], ordered[3]],
    source,
    startTime: Date.now(),
  };
  return { court: newCourt, waiting, winnersQueue, losersQueue, nextBracket };
}

function autoFillCourts(state) {
  if (!state.started) return state;
  // Move straggler waiting players (< 4) into the next bracket queue.
  state = distributeWaitingToBrackets(state);
  let courts = [...state.courts];
  let waiting = state.waiting;
  let winnersQueue = state.winnersQueue;
  let losersQueue = state.losersQueue;
  let nextBracket = state.nextBracket || 'winners';
  let filledAny = true;
  while (filledAny) {
    filledAny = false;
    for (let i = 0; i < courts.length; i++) {
      const result = tryFillCourt(
        { ...state, courts, waiting, winnersQueue, losersQueue, nextBracket },
        courts[i]
      );
      if (result) {
        courts[i] = result.court;
        waiting = result.waiting;
        winnersQueue = result.winnersQueue;
        losersQueue = result.losersQueue;
        nextBracket = result.nextBracket;
        filledAny = true;
      }
    }
    // After filling, redistribute any new stragglers and try again.
    if (!filledAny && waiting.length > 0 && waiting.length < 4) {
      const tmp = distributeWaitingToBrackets({ ...state, waiting, winnersQueue, losersQueue, nextBracket });
      if (tmp.waiting.length < waiting.length) {
        waiting = tmp.waiting;
        winnersQueue = tmp.winnersQueue;
        losersQueue = tmp.losersQueue;
        filledAny = true;
      }
    }
  }
  return unstickBrackets({ ...state, courts, waiting, winnersQueue, losersQueue, nextBracket });
}

// Brackets only. If no game is in progress and neither bracket can field four,
// no result will ever arrive to change that (e.g. 4-7 players on one court end
// up with 2 winners and 2 losers). Play one game with the brackets combined,
// next-up bracket first, rather than leaving everyone stuck.
function unstickBrackets(state) {
  if (!state.started || getQueueMode(state) !== 'brackets') return state;
  if (state.courts.some((c) => c.teamA)) return state;
  const courtIdx = state.courts.findIndex((c) => !c.teamA);
  if (courtIdx === -1) return state;
  const losersFirst = state.nextBracket === 'losers';
  const pool = losersFirst
    ? [...state.losersQueue, ...state.winnersQueue, ...state.waiting]
    : [...state.winnersQueue, ...state.losersQueue, ...state.waiting];
  const picked = takeFromLine(pool, 4, fixedPartners(state.players));
  if (!picked) return state;
  const ordered = splitFromPartners(shuffle(picked), state.players);
  const without = (queue) => queue.filter((id) => !picked.includes(id));
  return {
    ...state,
    waiting: without(state.waiting),
    winnersQueue: without(state.winnersQueue),
    losersQueue: without(state.losersQueue),
    courts: state.courts.map((c, i) =>
      i === courtIdx
        ? {
            ...c,
            teamA: [ordered[0], ordered[1]],
            teamB: [ordered[2], ordered[3]],
            source: 'mixed',
            startTime: Date.now(),
          }
        : c
    ),
  };
}

// If we're not in bracket mode (the queue type is winners stay or round robin),
// fold W/L queues back into waiting.
function ensureModeConsistency(state) {
  if (
    usesSingleLine(state) &&
    (state.winnersQueue.length || state.losersQueue.length)
  ) {
    return {
      ...state,
      waiting: [...state.waiting, ...state.winnersQueue, ...state.losersQueue],
      winnersQueue: [],
      losersQueue: [],
    };
  }
  return state;
}

// Winners-stay continuation: given the winners staying on (0, 1 or 2 players)
// and the waiting line, returns { teamA, teamB } for the next game on that
// court, or null if one can't be formed.
//  - Two winners normally split and each takes one of the next two singles.
//  - They stay together instead when they're a fixed pair, when a fixed pair is
//    first in line (the pair plays them as a team), or when the line doesn't
//    have two singles to split with.
//  - One winner (their partner rotated out) gets a single as a partner.
function planWinnersStayGame(staying, stayTogether, waiting, partners, players) {
  if (staying.length === 0) return null;
  const lastPartner = (id) => players.find((pl) => pl.id === id)?.lastPartner;
  const wasPartner = (x, y) => lastPartner(x) === y || lastPartner(y) === x;
  const inPairInLine = (id) => partners.has(id) && waiting.includes(partners.get(id));

  if (staying.length === 2) {
    const [s0, s1] = staying;
    const singles = waiting.filter((id) => !inPairInLine(id));
    const pairIsFirst = waiting.length > 0 && inPairInLine(waiting[0]);
    if (!stayTogether && !pairIsFirst && singles.length >= 2) {
      // Split the winners; pick the assignment with fewer repeat partners.
      const [f0, f1] = shuffle(singles.slice(0, 2));
      const c1 = (wasPartner(s0, f0) ? 1 : 0) + (wasPartner(s1, f1) ? 1 : 0);
      const c2 = (wasPartner(s0, f1) ? 1 : 0) + (wasPartner(s1, f0) ? 1 : 0);
      return c2 < c1
        ? { teamA: [s0, f1], teamB: [s1, f0] }
        : { teamA: [s0, f0], teamB: [s1, f1] };
    }
    const opponents = takeFromLine(waiting, 2, partners);
    return opponents ? { teamA: [s0, s1], teamB: opponents } : null;
  }

  // One winner staying: three more from the line, keeping any fixed pair whole.
  const [s0] = staying;
  const fresh = takeFromLine(waiting, 3, partners);
  if (!fresh) return null;
  const options = shuffle(fresh)
    .filter((x) => !(partners.has(x) && fresh.includes(partners.get(x))))
    .map((x) => ({ teamA: [s0, x], teamB: fresh.filter((id) => id !== x) }));
  if (options.length === 0) return null;
  const scored = options.map((o) => ({
    o,
    score:
      (wasPartner(o.teamA[0], o.teamA[1]) ? 1 : 0) + (wasPartner(o.teamB[0], o.teamB[1]) ? 1 : 0),
  }));
  const min = Math.min(...scored.map((x) => x.score));
  const best = scored.filter((x) => x.score === min);
  return best[Math.floor(Math.random() * best.length)].o;
}

// Every active player should be on a court or in a queue. Sessions saved before
// court removal was fixed can contain players who are in neither; put them back
// at the end of the waiting line and seat them if a court is free.
function reclaimStrandedPlayers(state) {
  const placed = new Set([
    ...state.waiting,
    ...state.winnersQueue,
    ...state.losersQueue,
    ...state.courts.flatMap((c) => (c.teamA ? [...c.teamA, ...c.teamB] : [])),
  ]);
  const stranded = state.players.filter((p) => !p.resting && !placed.has(p.id)).map((p) => p.id);
  if (stranded.length === 0) return state;
  return autoFillCourts(
    ensureModeConsistency({
      ...state,
      waiting: keepPairsTogether([...state.waiting, ...stranded], fixedPartners(state.players)),
    })
  );
}

// Bring a saved session up to date with the current state shape.
function prepareLoadedState(state) {
  return reclaimStrandedPlayers({ ...state, queueType: resolveQueueType(state) });
}

// ============================================================
// Reducer
// ============================================================
function reducer(state, action) {
  switch (action.type) {
    case 'LOAD': {
      // Hydrate fresh state with whatever we restored from storage.
      const loaded = action.payload || {};
      return prepareLoadedState({ ...state, ...loaded });
    }

    case 'TOAST':
      return { ...state, toast: { msg: action.msg, ts: Date.now() } };

    case 'CLEAR_TOAST':
      return { ...state, toast: null };

    case 'ADD_PLAYER': {
      const name = (action.name || '').trim();
      if (!name) return state;
      if (state.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
        return { ...state, toast: { msg: `"${name}" is already added`, ts: Date.now() } };
      }
      const newPlayer = {
        id: uid(),
        name,
        wins: 0,
        losses: 0,
        gamesPlayed: 0,
        consecutiveWins: 0,
        bestStreak: 0,
        lastPartner: null,
        resting: false,
      };
      const next = {
        ...state,
        undoStack: snapshotState(state, `add ${name}`),
        players: [...state.players, newPlayer],
        waiting: [...state.waiting, newPlayer.id],
      };
      return autoFillCourts(next);
    }

    case 'BULK_ADD_PLAYERS': {
      const lines = (action.text || '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length === 0) return state;
      const existing = new Set(state.players.map((p) => p.name.toLowerCase()));
      const fresh = [];
      for (const name of lines) {
        const lower = name.toLowerCase();
        if (existing.has(lower)) continue;
        existing.add(lower);
        fresh.push({
          id: uid(),
          name,
          wins: 0,
          losses: 0,
          gamesPlayed: 0,
          consecutiveWins: 0,
          bestStreak: 0,
          lastPartner: null,
          resting: false,
        });
      }
      if (fresh.length === 0) return state;
      const bulkNext = {
        ...state,
        undoStack: snapshotState(state, `bulk add ${fresh.length} players`),
        players: [...state.players, ...fresh],
        waiting: [...state.waiting, ...fresh.map((p) => p.id)],
        toast: { msg: `Added ${fresh.length} player${fresh.length === 1 ? '' : 's'}`, ts: Date.now() },
      };
      return autoFillCourts(bulkNext);
    }

    case 'REMOVE_PLAYER': {
      const id = action.id;
      const player = state.players.find((p) => p.id === id);
      let next = { ...state, undoStack: snapshotState(state, `remove ${player ? player.name : 'player'}`) };
      // If they're on a court, abandon that game and return others to waiting front
      next.courts = next.courts.map((court) => {
        if (court.teamA && (court.teamA.includes(id) || court.teamB.includes(id))) {
          const others = [...court.teamA, ...court.teamB].filter((pid) => pid !== id);
          others.forEach((pid) => {
            if (
              !next.waiting.includes(pid) &&
              !next.winnersQueue.includes(pid) &&
              !next.losersQueue.includes(pid)
            ) {
              next.waiting = [pid, ...next.waiting];
            }
          });
          return { ...court, teamA: null, teamB: null, source: null, startTime: null };
        }
        return court;
      });
      // Their fixed partner, if any, goes back to being a single.
      next.players = next.players
        .filter((p) => p.id !== id)
        .map((p) => (p.pairedWith === id ? { ...p, pairedWith: null } : p));
      next.waiting = next.waiting.filter((pid) => pid !== id);
      next.winnersQueue = next.winnersQueue.filter((pid) => pid !== id);
      next.losersQueue = next.losersQueue.filter((pid) => pid !== id);
      next = ensureModeConsistency(next);
      return autoFillCourts(next);
    }

    case 'TOGGLE_PLAYER_REST': {
      const id = action.id;
      const player = state.players.find((p) => p.id === id);
      if (!player) return state;
      const becomingResting = !player.resting;
      // A fixed pair rests and resumes together.
      const partnerId = fixedPartners(state.players).get(id);
      const partner = partnerId != null ? state.players.find((p) => p.id === partnerId) : null;
      const ids = partner ? [id, partner.id] : [id];
      const who = partner ? `${player.name} & ${partner.name}` : player.name;
      let next = {
        ...state,
        undoStack: snapshotState(state, becomingResting ? `rest ${who}` : `resume ${who}`),
      };
      next.players = next.players.map((p) =>
        ids.includes(p.id)
          ? { ...p, resting: becomingResting, consecutiveWins: becomingResting ? 0 : p.consecutiveWins }
          : p
      );
      if (becomingResting) {
        // If on a court, abandon the game and return the others to the front of waiting.
        next.courts = next.courts.map((court) => {
          if (court.teamA && ids.some((pid) => court.teamA.includes(pid) || court.teamB.includes(pid))) {
            const others = [...court.teamA, ...court.teamB].filter((pid) => !ids.includes(pid));
            others.forEach((pid) => {
              if (
                !next.waiting.includes(pid) &&
                !next.winnersQueue.includes(pid) &&
                !next.losersQueue.includes(pid)
              ) {
                next.waiting = [pid, ...next.waiting];
              }
            });
            return { ...court, teamA: null, teamB: null, source: null, startTime: null };
          }
          return court;
        });
        next.waiting = next.waiting.filter((pid) => !ids.includes(pid));
        next.winnersQueue = next.winnersQueue.filter((pid) => !ids.includes(pid));
        next.losersQueue = next.losersQueue.filter((pid) => !ids.includes(pid));
        next.toast = { msg: `${who} ${partner ? 'are' : 'is'} resting`, ts: Date.now() };
      } else {
        // Resuming — add to back of waiting; distribution/auto-fill will sort it out.
        next.waiting = [...next.waiting.filter((pid) => !ids.includes(pid)), ...ids];
        next.toast = { msg: `${who} ${partner ? 'are' : 'is'} back in the queue`, ts: Date.now() };
      }
      next = ensureModeConsistency(next);
      return autoFillCourts(next);
    }

    case 'PAIR_PLAYERS': {
      const { a, b } = action;
      const pa = state.players.find((p) => p.id === a);
      const pb = state.players.find((p) => p.id === b);
      if (!pa || !pb || a === b) return state;
      const fail = (msg) => ({ ...state, toast: { msg, ts: Date.now() } });
      const partners = fixedPartners(state.players);
      if (partners.has(a) || partners.has(b)) {
        return fail(`${partners.has(a) ? pa.name : pb.name} is already in a fixed pair`);
      }
      if (!!pa.resting !== !!pb.resting) {
        return fail('Resume or rest both players before pairing them');
      }
      // Mid-game they can only be paired if they're already partners on a court.
      const courtOf = (id) =>
        state.courts.find((c) => c.teamA && (c.teamA.includes(id) || c.teamB.includes(id)));
      const courtA = courtOf(a);
      const courtB = courtOf(b);
      if (courtA || courtB) {
        const sameTeam =
          courtA &&
          courtA === courtB &&
          [courtA.teamA, courtA.teamB].some((t) => t.includes(a) && t.includes(b));
        if (!sameTeam) return fail("Can't pair mid-game — wait until both are off the court");
      }

      let next = {
        ...state,
        undoStack: snapshotState(state, `pair ${pa.name} & ${pb.name}`),
        players: state.players.map((p) =>
          p.id === a ? { ...p, pairedWith: b } : p.id === b ? { ...p, pairedWith: a } : p
        ),
        toast: { msg: `${pa.name} & ${pb.name} will always play together`, ts: Date.now() },
      };
      // Stand them together in line. If they're in different lines, the second
      // player joins the first one's line.
      const lines = ['waiting', 'winnersQueue', 'losersQueue'];
      const lineOf = (id) => lines.find((key) => next[key].includes(id));
      const lineA = lineOf(a);
      const lineB = lineOf(b);
      if (lineA && lineB && lineA !== lineB) {
        next[lineB] = next[lineB].filter((id) => id !== b);
        next[lineA] = [...next[lineA], b];
      }
      const nowPartners = fixedPartners(next.players);
      for (const key of lines) next[key] = keepPairsTogether(next[key], nowPartners);
      return autoFillCourts(next);
    }

    case 'UNPAIR_PLAYER': {
      const player = state.players.find((p) => p.id === action.id);
      const partnerId = fixedPartners(state.players).get(action.id);
      if (!player || partnerId == null) return state;
      const partner = state.players.find((p) => p.id === partnerId);
      return {
        ...state,
        undoStack: snapshotState(state, `unpair ${player.name} & ${partner.name}`),
        players: state.players.map((p) =>
          p.id === player.id || p.id === partnerId ? { ...p, pairedWith: null } : p
        ),
        toast: { msg: `${player.name} & ${partner.name} are no longer a fixed pair`, ts: Date.now() },
      };
    }

    case 'CLEAR_ALL': {
      const fresh = initialState();
      return {
        ...fresh,
        queueType: resolveQueueType(state),
        undoStack: snapshotState(state, 'clear all'),
      };
    }

    case 'SET_QUEUE_TYPE': {
      const queueType = action.value;
      if (!QUEUE_TYPES.includes(queueType)) return state;
      if (queueType === resolveQueueType(state)) return state;
      let next = {
        ...state,
        undoStack: snapshotState(state, 'change queue type'),
        queueType,
        // Win streaks only mean something under winners-stay rules; start them
        // fresh so a streak earned under other rules can't rotate anyone out.
        players: state.players.map((p) => ({ ...p, consecutiveWins: 0 })),
      };
      next = ensureModeConsistency(next);
      return autoFillCourts(next);
    }

    case 'SET_NUM_COURTS': {
      const parsed = parseInt(action.value, 10);
      // Ignore anything that isn't a number (e.g. a field cleared mid-edit)
      // rather than guessing a count and closing courts by accident.
      if (!Number.isInteger(parsed)) return state;
      const newCount = Math.max(MIN_COURTS, Math.min(MAX_COURTS, parsed));
      if (newCount === state.numCourts) return state;
      let next = { ...state, undoStack: snapshotState(state, 'change court count'), numCourts: newCount };
      if (next.started) {
        const { courts, displaced } = resizeCourts(next.courts, newCount);
        next.courts = courts;
        if (displaced.length > 0) {
          // Their game was cut short, so they go to the front of the line.
          next.waiting = [...displaced, ...next.waiting];
          const closed = state.numCourts - newCount;
          next.toast = {
            msg: `${closed === 1 ? 'Court' : `${closed} courts`} removed — ${displaced.length} players moved to the front of the line`,
            ts: Date.now(),
          };
        }
        next = ensureModeConsistency(next);
        next = autoFillCourts(next);
      }
      return next;
    }

    case 'SET_SESSION_NAME':
      return { ...state, sessionName: action.value };

    case 'SET_SESSION_DATE':
      return { ...state, sessionDate: action.value };

    case 'START_GAMES': {
      const activePlayers = state.players.filter((p) => !p.resting);
      if (activePlayers.length < 4) {
        return { ...state, toast: { msg: 'Need at least 4 active players to start', ts: Date.now() } };
      }
      let next = {
        ...state,
        undoStack: snapshotState(state, 'start games'),
        started: true,
        waiting: keepPairsTogether(shuffle(state.waiting), fixedPartners(state.players)),
        nextBracket: 'winners',
      };
      next.courts = setupCourts(next.courts, next.numCourts);
      return autoFillCourts(next);
    }

    case 'RESET_ROUND': {
      let next = {
        ...state,
        undoStack: snapshotState(state, 'reset round'),
        waiting: keepPairsTogether(
          state.players.filter((p) => !p.resting).map((p) => p.id),
          fixedPartners(state.players)
        ),
        winnersQueue: [],
        losersQueue: [],
        nextBracket: 'winners',
        courts: state.courts.map((c) => ({
          ...c,
          teamA: null,
          teamB: null,
          source: null,
          startTime: null,
        })),
        history: [],
        pairings: {},
        lastGameOf: {},
        started: false,
        players: state.players.map((p) => ({
          ...p,
          wins: 0,
          losses: 0,
          gamesPlayed: 0,
          consecutiveWins: 0,
          bestStreak: 0,
        })),
      };
      return next;
    }

    case 'RECORD_WIN': {
      const { courtIdx, team } = action;
      const court = state.courts[courtIdx];
      if (!court || !court.teamA) return state;
      const winners = team === 'A' ? court.teamA : court.teamB;
      const losers = team === 'A' ? court.teamB : court.teamA;

      // The score is optional. Keep it only if it's a valid pair of whole
      // numbers that agrees with who won; otherwise record the win without one.
      const isScore = (n) => Number.isInteger(n) && n >= 0 && n <= MAX_SCORE;
      let winnerScore = team === 'A' ? action.scoreA : action.scoreB;
      let loserScore = team === 'A' ? action.scoreB : action.scoreA;
      if (!isScore(winnerScore) || !isScore(loserScore) || winnerScore <= loserScore) {
        winnerScore = null;
        loserScore = null;
      }

      let next = { ...state, undoStack: snapshotState(state, `Court ${court.id} win`) };

      // Update player stats and record last partner
      next.players = next.players.map((p) => {
        const inTeamA = court.teamA.includes(p.id);
        const inTeamB = court.teamB.includes(p.id);
        const partner = inTeamA
          ? court.teamA.find((id) => id !== p.id)
          : inTeamB
          ? court.teamB.find((id) => id !== p.id)
          : undefined;
        const partnerUpdate = partner !== undefined ? { lastPartner: partner } : {};

        if (winners.includes(p.id)) {
          const cw = (p.consecutiveWins || 0) + 1;
          return {
            ...p,
            ...partnerUpdate,
            wins: p.wins + 1,
            gamesPlayed: p.gamesPlayed + 1,
            consecutiveWins: cw,
            bestStreak: Math.max(p.bestStreak || 0, cw),
          };
        }
        if (losers.includes(p.id)) {
          return {
            ...p,
            ...partnerUpdate,
            losses: p.losses + 1,
            gamesPlayed: p.gamesPlayed + 1,
            consecutiveWins: 0,
          };
        }
        return p;
      });

      // Capture history (newest first)
      const endTime = Date.now();
      const durationMs = court.startTime ? endTime - court.startTime : null;
      const nameOf = (id) => next.players.find((p) => p.id === id)?.name || '?';
      next.history = [
        {
          court: court.id,
          winners: winners.map(nameOf),
          losers: losers.map(nameOf),
          winnerScore,
          loserScore,
          source: court.source,
          time: new Date(endTime),
          durationMs,
        },
        ...next.history,
      ];

      next.pairings = recordPairings(next.pairings, court.teamA, court.teamB);
      const gameNumber = next.history.length;
      next.lastGameOf = { ...(next.lastGameOf || {}) };
      for (const pid of [...winners, ...losers]) next.lastGameOf[pid] = gameNumber;

      const mode = getQueueMode(next);

      if (mode === 'roundRobin') {
        // Round robin: all four come off and rejoin the back of the line
        // (losers ahead of winners); autoFill picks the next four.
        next.waiting = [...next.waiting, ...losers, ...winners];
        next.courts = next.courts.map((c, i) =>
          i === courtIdx
            ? { ...c, teamA: null, teamB: null, source: null, startTime: null }
            : c
        );
      } else if (mode === 'single') {
        // Winners stay:
        // - Losers go to back of queue.
        // - Winners stay on (and split) unless they've already won 2+ in a row.
        // - A fixed pair stays or leaves as one, and never splits.
        const partners = fixedPartners(next.players);
        const streakOf = (pid) => next.players.find((pl) => pl.id === pid)?.consecutiveWins || 0;
        const winnersArePair = partners.get(winners[0]) === winners[1];
        let waiting = [...next.waiting, ...losers];
        let staying = [];
        let leaving = [];
        if (winnersArePair) {
          if (winners.some((pid) => streakOf(pid) >= 2)) leaving = [...winners];
          else staying = [...winners];
        } else {
          for (const pid of winners) (streakOf(pid) >= 2 ? leaving : staying).push(pid);
        }
        if (leaving.length > 0) {
          // Reset their streak on rotation out
          next.players = next.players.map((pl) =>
            leaving.includes(pl.id) ? { ...pl, consecutiveWins: 0 } : pl
          );
        }
        waiting = [...waiting, ...leaving];

        let updatedCourt = { ...court, teamA: null, teamB: null, source: null, startTime: null };

        const game = planWinnersStayGame(staying, winnersArePair, waiting, partners, next.players);
        if (game) {
          const fresh = [...game.teamA, ...game.teamB].filter((pid) => !staying.includes(pid));
          waiting = waiting.filter((pid) => !fresh.includes(pid));
          updatedCourt = {
            ...court,
            teamA: game.teamA,
            teamB: game.teamB,
            source: 'continued',
            startTime: Date.now(),
          };
        } else {
          // Can't immediately field a continuation game; let autoFill handle it
          waiting = [...waiting, ...staying];
        }

        next.courts = next.courts.map((c, i) => (i === courtIdx ? updatedCourt : c));
        next.waiting = waiting;
      } else {
        // Bracket mode: winners and losers go to their respective queues.
        next.winnersQueue = [...next.winnersQueue, ...winners];
        next.losersQueue = [...next.losersQueue, ...losers];
        next.courts = next.courts.map((c, i) =>
          i === courtIdx
            ? { ...c, teamA: null, teamB: null, source: null, startTime: null }
            : c
        );
      }

      return autoFillCourts(next);
    }

    case 'EDIT_COURT_PLAYERS': {
      const { courtIdx, teamA, teamB } = action;
      const court = state.courts[courtIdx];
      if (!court || !court.teamA) return state;

      // A fixed pair can't be put on opposite teams, or on court without each other.
      const editPartners = fixedPartners(state.players);
      for (const team of [teamA, teamB]) {
        for (const pid of team) {
          const partnerId = editPartners.get(pid);
          if (partnerId != null && !team.includes(partnerId)) {
            const nameOf = (x) => state.players.find((p) => p.id === x)?.name || '?';
            return {
              ...state,
              toast: {
                msg: `${nameOf(pid)} & ${nameOf(partnerId)} are a fixed pair — keep them on the same team`,
                ts: Date.now(),
              },
            };
          }
        }
      }

      const oldPlayers = [...court.teamA, ...court.teamB];
      const newPlayers = [...teamA, ...teamB];
      const removed = oldPlayers.filter((id) => !newPlayers.includes(id));
      const added = newPlayers.filter((id) => !oldPlayers.includes(id));

      // Remove added players from whichever queue they're in
      let waiting = state.waiting.filter((id) => !added.includes(id));
      let winnersQueue = state.winnersQueue.filter((id) => !added.includes(id));
      let losersQueue = state.losersQueue.filter((id) => !added.includes(id));

      // Return removed players to the front of waiting
      waiting = [...removed, ...waiting];

      const courts = state.courts.map((c, i) =>
        i === courtIdx ? { ...c, teamA, teamB } : c
      );

      return {
        ...state,
        undoStack: snapshotState(state, `Edit Court ${court.id} players`),
        courts,
        waiting,
        winnersQueue,
        losersQueue,
      };
    }

    case 'UNDO': {
      if (state.undoStack.length === 0) {
        return { ...state, toast: { msg: 'Nothing to undo', ts: Date.now() } };
      }
      const stack = [...state.undoStack];
      const top = stack.pop();
      return {
        ...top.data,
        undoStack: stack,
        toast: { msg: `Undid: ${top.label}`, ts: Date.now() },
      };
    }

    case 'NEW_SESSION': {
      const fresh = initialState();
      return { ...fresh, queueType: resolveQueueType(state), undoStack: snapshotState(state, 'new session') };
    }

    case 'END_SESSION_LOCAL': {
      // After archiving externally, reset local state.
      const fresh = initialState();
      return {
        ...fresh,
        queueType: resolveQueueType(state),
        undoStack: snapshotState(state, 'end session'),
        toast: { msg: action.msg || 'Session ended', ts: Date.now() },
      };
    }

    default:
      return state;
  }
}

// ============================================================
// Context + provider
// ============================================================
const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, undefined, () => {
    const fresh = initialState();
    const loaded = loadLiveState();
    if (loaded) {
      return prepareLoadedState({
        ...fresh,
        ...loaded,
        // The session-local fields don't persist across reloads.
        undoStack: [],
        toast:
          loaded.players?.length > 0 || loaded.history?.length > 0
            ? { msg: 'Session restored from your last visit', ts: Date.now() }
            : null,
      });
    }
    return fresh;
  });

  // Auto-save every meaningful state change (debounced trivially via batching)
  const initialSaveRef = useRef(false);
  useEffect(() => {
    // Skip the very first save during initial mount in StrictMode double-invoke
    if (!initialSaveRef.current) {
      initialSaveRef.current = true;
    }
    saveLiveState(state);
  }, [state]);

  // Auto-clear toasts after 1.8s
  useEffect(() => {
    if (!state.toast) return;
    const t = setTimeout(() => dispatch({ type: 'CLEAR_TOAST' }), 1800);
    return () => clearTimeout(t);
  }, [state.toast]);

  return <StoreContext.Provider value={{ state, dispatch }}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
