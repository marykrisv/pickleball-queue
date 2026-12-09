import { useEffect, useState } from 'react';
import { formatDuration } from '../../util';

/** How long a game has been running, updated every second. */
export default function CourtTimer({ startTime }: { startTime: number | null }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  return <span className="court-timer">⏱ {formatDuration(startTime ? now - startTime : 0)}</span>;
}
