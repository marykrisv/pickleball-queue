import type { PlayerId, QueueType, Team, TeamSide } from '../types';

export type Action =
  // Players
  | { type: 'ADD_PLAYER'; name: string }
  | { type: 'BULK_ADD_PLAYERS'; text: string }
  | { type: 'REMOVE_PLAYER'; id: PlayerId }
  | { type: 'TOGGLE_PLAYER_REST'; id: PlayerId }
  | { type: 'PAIR_PLAYERS'; a: PlayerId; b: PlayerId }
  | { type: 'UNPAIR_PLAYER'; id: PlayerId }
  // Settings
  | { type: 'SET_QUEUE_TYPE'; value: QueueType }
  | { type: 'SET_NUM_COURTS'; value: number }
  // Games
  | { type: 'START_GAMES' }
  | { type: 'RESET_ROUND' }
  | {
      type: 'RECORD_WIN';
      courtIdx: number;
      team: TeamSide;
      scoreA?: number | null;
      scoreB?: number | null;
    }
  | { type: 'EDIT_COURT_PLAYERS'; courtIdx: number; teamA: Team; teamB: Team }
  | { type: 'FILL_COURT'; courtIdx: number; teamA: Team; teamB: Team }
  // Line-up mode
  | { type: 'LINE_UP'; id: PlayerId }
  | { type: 'JOIN_GROUP'; id: PlayerId; groupId: string; side?: TeamSide }
  | { type: 'SWAP_IN_LINE'; a: PlayerId; b: PlayerId }
  | { type: 'LEAVE_GROUP'; id: PlayerId }
  // Session
  | { type: 'SET_SESSION_NAME'; value: string }
  | { type: 'SET_SESSION_DATE'; value: string }
  | { type: 'NEW_SESSION' }
  | { type: 'END_SESSION_LOCAL'; msg?: string }
  | { type: 'CLEAR_ALL' }
  | { type: 'UNDO' }
  | { type: 'TOAST'; msg: string }
  | { type: 'CLEAR_TOAST' };

/** The action of the given type, e.g. `ActionOf<'ADD_PLAYER'>`. */
export type ActionOf<T extends Action['type']> = Extract<Action, { type: T }>;
