import type { AppState } from '../types';
import type { Action } from './actions';
import { editCourtPlayers, fillCourtByHand, recordWin } from './handlers/games';
import { joinGroup, leaveGroup, lineUp, swapInLine } from './handlers/lineUp';
import {
  addPlayer,
  bulkAddPlayers,
  pairPlayers,
  removePlayer,
  togglePlayerRest,
  unpairPlayer,
} from './handlers/players';
import {
  endSession,
  freshSession,
  resetRound,
  setNumCourts,
  setQueueType,
  startGames,
  undo,
} from './handlers/session';
import { withToast } from './helpers';

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'ADD_PLAYER':
      return addPlayer(state, action);
    case 'BULK_ADD_PLAYERS':
      return bulkAddPlayers(state, action);
    case 'REMOVE_PLAYER':
      return removePlayer(state, action);
    case 'TOGGLE_PLAYER_REST':
      return togglePlayerRest(state, action);
    case 'PAIR_PLAYERS':
      return pairPlayers(state, action);
    case 'UNPAIR_PLAYER':
      return unpairPlayer(state, action);

    case 'SET_QUEUE_TYPE':
      return setQueueType(state, action);
    case 'SET_NUM_COURTS':
      return setNumCourts(state, action);

    case 'START_GAMES':
      return startGames(state);
    case 'RESET_ROUND':
      return resetRound(state);
    case 'RECORD_WIN':
      return recordWin(state, action);
    case 'EDIT_COURT_PLAYERS':
      return editCourtPlayers(state, action);
    case 'FILL_COURT':
      return fillCourtByHand(state, action);

    case 'LINE_UP':
      return lineUp(state, action);
    case 'JOIN_GROUP':
      return joinGroup(state, action);
    case 'SWAP_IN_LINE':
      return swapInLine(state, action);
    case 'LEAVE_GROUP':
      return leaveGroup(state, action);

    case 'SET_SESSION_NAME':
      return { ...state, sessionName: action.value };
    case 'SET_SESSION_DATE':
      return { ...state, sessionDate: action.value };
    case 'NEW_SESSION':
      return freshSession(state, 'new session');
    case 'END_SESSION_LOCAL':
      return endSession(state, action);
    case 'CLEAR_ALL':
      return freshSession(state, 'clear all');
    case 'UNDO':
      return undo(state);

    case 'TOAST':
      return withToast(state, action.msg);
    case 'CLEAR_TOAST':
      return { ...state, toast: null };
  }
}
