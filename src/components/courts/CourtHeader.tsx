import type { ReactNode } from 'react';
import type { CourtSource } from '../../types';

const SOURCE_LABELS: Record<CourtSource, string> = {
  initial: 'Initial Round',
  winners: 'Winners Bracket',
  losers: 'Losers Bracket',
  waiting: 'Waiting Line',
  continued: 'Winners Stay',
  'round-robin': 'Round Robin',
  mixed: 'Mixed Brackets',
  'line-up': 'Lined Up',
  manual: 'Picked by Hand',
};

interface Props {
  title: string;
  /** Where the players on the court came from; null for an empty court. */
  source: CourtSource | null;
  children?: ReactNode;
}

export default function CourtHeader({ title, source, children }: Props) {
  return (
    <div className="court-header">
      <div className="court-name">{title}</div>
      {source ? (
        <span className={`court-source-tag ${source}`}>{SOURCE_LABELS[source] || source}</span>
      ) : (
        <span className="court-source-tag">Available</span>
      )}
      {children}
    </div>
  );
}
