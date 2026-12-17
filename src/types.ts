// Shared domain types.

export type PlayerId = string;

export interface Player {
  id: PlayerId;
  name: string;
  wins: number;
  losses: number;
  gamesPlayed: number;
  /** Current win streak. Under winners-stay rules a streak rotates the player off. */
  consecutiveWins: number;
  bestStreak: number;
  /** Their partner in their last game, so the next game can avoid a repeat. */
  lastPartner: PlayerId | null;
  resting: boolean;
  /** How many round robin rounds they have sat out. */
  sitOuts: number;
  /** How many rounds in a row they have sat out; back to 0 once they play. */
  sitOutStreak: number;
  /**
   * Sit-outs they are treated as already having had when working out whose
   * turn it is to sit. Given to someone who joins late or comes back from a
   * rest, so they don't sit out again and again to catch up with the others.
   */
  sitOutCredit: number;
  /** Fixed partner: the two are always picked together and put on the same team. */
  pairedWith: PlayerId | null;
}

export type Team = [PlayerId, PlayerId];
export type TeamSide = 'A' | 'B';

/** Two teams facing each other. */
export interface Matchup {
  teamA: Team;
  teamB: Team;
}

/**
 * The rules the session is played under, chosen in Settings.
 *  - winnersStay: one line; winners stay on and split, and come off after a streak.
 *  - brackets: winners play winners and losers play losers, taking turns.
 *  - roundRobin: all four come off after each game and partners are mixed.
 *  - lineUp: players line up in groups with who they want to play with.
 */
export type QueueType = 'winnersStay' | 'brackets' | 'roundRobin' | 'lineUp';

/**
 * Line-up mode: players who have lined up to play together, on the side each
 * chose. Up to two a side; four make a game.
 */
export interface LineUpGroup {
  id: string;
  teamA: PlayerId[];
  teamB: PlayerId[];
}

export type Bracket = 'winners' | 'losers';

/** Where the four players on a court came from. */
export type CourtSource =
  | 'waiting'
  | 'initial'
  | 'winners'
  | 'losers'
  | 'continued'
  | 'round-robin'
  | 'mixed'
  | 'line-up'
  | 'manual';

export interface EmptyCourt {
  id: number;
  teamA: null;
  teamB: null;
  source: null;
  startTime: null;
}

export interface ActiveCourt extends Matchup {
  id: number;
  source: CourtSource;
  /** When the game started (ms since epoch). */
  startTime: number | null;
}

export type Court = EmptyCourt | ActiveCourt;

/** How often two players have been partners and opponents this round. */
export interface PairStats {
  partner: number;
  opponent: number;
}

/** Pair stats keyed by the two player ids, as "idA|idB". */
export type Pairings = Record<string, PairStats>;

export interface GameRecord {
  court: number;
  /** Player names, not ids, so the record survives players being removed. */
  winners: string[];
  losers: string[];
  winnerScore?: number | null;
  loserScore?: number | null;
  source: CourtSource | null;
  /** A Date while the session is live; an ISO string once archived. */
  time: Date | string;
  durationMs: number | null;
}

export interface Toast {
  msg: string;
  ts: number;
}

export interface AppState {
  /**
   * Identifies this session in Past Sessions, so ending it again (after undoing
   * the first time) replaces the saved copy and doesn't add a second one.
   */
  sessionId: string;
  sessionName: string;
  sessionDate: string;
  players: Player[];
  /**
   * Everyone in line (winners stay, round robin), those yet to play
   * (brackets), or the waitlist of people who haven't lined up (line-up).
   */
  waiting: PlayerId[];
  /** Line-up mode: the groups lined up for a court, first in line first. Empty in other modes. */
  groups: LineUpGroup[];
  winnersQueue: PlayerId[];
  losersQueue: PlayerId[];
  courts: Court[];
  numCourts: number;
  queueType: QueueType;
  /** Used to mix partners and opponents in round robin. */
  pairings: Pairings;
  /** Player id -> number of the last game they finished this round. */
  lastGameOf: Record<PlayerId, number>;
  /** How many games had been finished when the current round robin round started. */
  roundStartGame: number;
  /** Finished games, newest first. */
  history: GameRecord[];
  started: boolean;
  /** Which bracket fills the next court; flips each time a bracket court fills. */
  nextBracket: Bracket;
  undoStack: UndoEntry[];
  toast: Toast | null;
}

/** The part of the state that is saved and restored; the rest is per page load. */
export type SavedState = Omit<AppState, 'undoStack' | 'toast'>;

export interface UndoEntry {
  data: SavedState;
  label: string;
}

/** The three lines a player can stand in. */
export type LineKey = 'waiting' | 'winnersQueue' | 'losersQueue';
export type Lines = Pick<AppState, LineKey>;

/** A session saved to Past Sessions. */
export interface ArchivedSession {
  id: string;
  name: string;
  date: string;
  endedAt: string;
  players: Player[];
  history: GameRecord[];
}

/** What the exports and the leaderboard need to know about a session, live or archived. */
export interface SessionSummary {
  name: string;
  date: string;
  endedAt: string | null;
  players: Player[];
  history: GameRecord[];
}
