import { useStore } from '../state/store';

export default function Toast() {
  const { state } = useStore();
  return <div className={`toast ${state.toast ? 'show' : ''}`}>{state.toast?.msg || ''}</div>;
}
