import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  type Dispatch,
  type ReactNode,
} from 'react';
import type { AppState } from '../types';
import type { Action } from './actions';
import { toast } from './helpers';
import { initialState } from './initialState';
import { reducer } from './reducer';
import { loadLiveState, saveLiveState } from './storage';

const TOAST_DURATION_MS = 1800;

interface Store {
  state: AppState;
  dispatch: Dispatch<Action>;
}

const StoreContext = createContext<Store | null>(null);

/** The session to open with: the one saved from the last visit, or a blank one. */
function openingState(): AppState {
  const restored = loadLiveState();
  if (!restored) return initialState();
  const hasContent = restored.players.length > 0 || restored.history.length > 0;
  return {
    ...restored,
    toast: hasContent ? toast('Session restored from your last visit') : null,
  };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, openingState);

  // Save on every change, so a refresh doesn't lose the session.
  useEffect(() => {
    saveLiveState(state);
  }, [state]);

  // Toasts clear themselves.
  useEffect(() => {
    if (!state.toast) return;
    const timer = setTimeout(() => dispatch({ type: 'CLEAR_TOAST' }), TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [state.toast]);

  return <StoreContext.Provider value={{ state, dispatch }}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside StoreProvider');
  return store;
}
