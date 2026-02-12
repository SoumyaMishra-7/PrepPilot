import { useEffect, useRef, useState } from 'react';
import './Timer.css';

interface TimerProps {
  duration: number;
  onComplete: () => void;
}

const formatTime = (ms: number) => {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

function Timer({ duration, onComplete }: TimerProps) {
  const [remaining, setRemaining] = useState(duration);
  const [isRunning, setIsRunning] = useState(true);
  const intervalRef = useRef<number | null>(null);
  const endTimeRef = useRef<number | null>(null);

  useEffect(() => {
    setRemaining(duration);
    endTimeRef.current = null;
  }, [duration]);

  useEffect(() => {
    if (!isRunning) {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    endTimeRef.current = Date.now() + remaining;
    intervalRef.current = window.setInterval(() => {
      if (!endTimeRef.current) return;
      const nextRemaining = Math.max(endTimeRef.current - Date.now(), 0);
      setRemaining(nextRemaining);

      if (nextRemaining <= 0) {
        window.clearInterval(intervalRef.current!);
        intervalRef.current = null;
        endTimeRef.current = null;
        setIsRunning(false);
        onComplete();
      }
    }, 250);

    return () => {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [isRunning, onComplete]);

  const progress = Math.max(0, Math.min(100, (remaining / duration) * 100));

  return (
    <div className="timer">
      <div className="timer-display">
        <div className="timer-text">{formatTime(remaining)}</div>
        <div className="timer-progress">
          <div className="timer-progress-fill" style={{ width: `${progress}%` }} />
        </div>
      </div>
      <button className="timer-toggle" onClick={() => setIsRunning(prev => !prev)}>
        {isRunning ? 'Pause' : 'Resume'}
      </button>
    </div>
  );
}

export default Timer;
