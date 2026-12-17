import type { AppState } from '../types';
import { todayISO, uid } from '../util';

export function initialState(): AppState {
  return {
    sessionId: uid(),
    sessionName: 'Pickleball Session',
    sessionDate: todayISO(),
    players: [],
    waiting: [],
    groups: [],
    winnersQueue: [],
    losersQueue: [],
    courts: [],
    numCourts: 2,
    queueType: 'winnersStay',
    pairings: {},
    lastGameOf: {},
    roundStartGame: 0,
    history: [],
    started: false,
    nextBracket: 'winners',
    undoStack: [],
    toast: null,
  };
}
