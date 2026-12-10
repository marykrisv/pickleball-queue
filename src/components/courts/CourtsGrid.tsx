import { isPlaying } from '../../game/courts';
import { useStore } from '../../state/store';
import ActiveCourt from './ActiveCourt';
import EmptyCourt from './EmptyCourt';

export default function CourtsGrid() {
  const { state } = useStore();
  if (!state.started) {
    return <div className="empty-state">Add players and click "Start Games" to begin</div>;
  }
  return (
    <div className="courts-grid">
      {state.courts.map((court, courtIdx) =>
        isPlaying(court) ? (
          // Keyed by game, so each new game starts with empty score boxes.
          <ActiveCourt key={`${courtIdx}-${court.startTime}`} court={court} courtIdx={courtIdx} />
        ) : (
          <EmptyCourt key={courtIdx} court={court} courtIdx={courtIdx} />
        )
      )}
    </div>
  );
}
