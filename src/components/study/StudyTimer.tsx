import { useEffect, useState } from 'react';
import { formatTimerHMS } from './studyUtils';

interface StudyTimerProps {
  startedAt: string;
  className?: string;
}

/**
 * Displays a live HH:MM:SS elapsed timer derived strictly from the persisted
 * started_at timestamp so reloads never lose or drift elapsed time.
 */
export function StudyTimer({ startedAt, className = '' }: StudyTimerProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setNowMs(Date.now());
    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [startedAt]);

  return (
    <span
      className={`font-mono tabular-nums tracking-tight ${className}`}
      aria-live="off"
      aria-label={`Elapsed study time ${formatTimerHMS(startedAt, nowMs)}`}
    >
      {formatTimerHMS(startedAt, nowMs)}
    </span>
  );
}
