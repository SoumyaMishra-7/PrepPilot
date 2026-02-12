import { useEffect, useState } from 'react';
import InterviewChat from './components/InterviewChat';
import Timer from './components/Timer';
import ScoreCard from './components/ScoreCard';
import { InterviewMode, InterviewStyle, LeetCodeProblem, InterviewSession } from '../../shared/types';
import { sendMessage } from '../../shared/messaging';
import { getCurrentSession, updateCurrentSession } from '../../shared/storage';
import './App.css';

type AppState = 'idle' | 'extracting' | 'ready' | 'interviewing' | 'completed' | 'error';

const getInterviewDurationMs = (difficulty?: LeetCodeProblem['difficulty']) => {
  if (difficulty === 'Easy') return 20 * 60 * 1000;
  if (difficulty === 'Medium') return 30 * 60 * 1000;
  if (difficulty === 'Hard') return 60 * 60 * 1000;
  return 30 * 60 * 1000;
};

function App() {
  const [state, setState] = useState<AppState>('idle');
  const [problem, setProblem] = useState<LeetCodeProblem | null>(null);
  const [session, setSession] = useState<InterviewSession | null>(null);
  const [mode, setMode] = useState<InterviewMode>('medium');
  const [style, setStyle] = useState<InterviewStyle>('strict');
  const [errorMessage, setErrorMessage] = useState<string>('');

  useEffect(() => {
    (async () => {
      const current = await getCurrentSession();
      if (current) {
        setSession(current);
        setProblem(current.problem);
        setMode(current.mode || 'medium');
        setStyle(current.style || 'strict');
        setState('interviewing');
        return;
      }
      await extractProblem();
    })();
  }, []);

  const extractProblem = async () => {
    setState('extracting');
    setErrorMessage('');
    try {
      const response = await sendMessage<{ problem?: LeetCodeProblem }>('EXTRACT_PROBLEM');
      if (response?.problem) {
        setProblem(response.problem);
        setState('ready');
      } else {
        setErrorMessage('Could not extract the problem. Open a supported problem page and retry.');
        setState('error');
      }
    } catch (error) {
      setErrorMessage('Failed to extract the problem. Reload the tab and retry.');
      setState('error');
    }
  };

  const startInterview = async () => {
    if (!problem) return;
    setErrorMessage('');
    try {
      const response = await sendMessage<{ success: boolean; sessionId: string }>('START_INTERVIEW', {
        problem,
        mode,
        style
      });
      if (response.success) {
        const newSession: InterviewSession = {
          id: response.sessionId,
          problem,
          mode,
          style,
          startedAt: Date.now(),
          questions: [],
          answers: [],
          completed: false
        };
        setSession(newSession);
        await updateCurrentSession(newSession);
        setState('interviewing');
      }
    } catch (error) {
      setErrorMessage('Failed to start interview. Check your Groq API key.');
      setState('error');
    }
  };

  const handleInterviewComplete = (completed: InterviewSession) => {
    setSession(completed);
    setState('completed');
  };

  const handleTimeUp = async () => {
    if (!session || session.completed) return;
    try {
      const response = await sendMessage<{ success: boolean; score: any }>('END_INTERVIEW');
      if (response.success) {
        const completed: InterviewSession = {
          ...session,
          endedAt: Date.now(),
          completed: true,
          score: response.score
        };
        setSession(completed);
        setState('completed');
      }
    } catch (error) {
      setErrorMessage('Failed to end interview. Please try again.');
      setState('error');
    }
  };

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>AI Interview Mode</h1>
          <p className="subtitle">LeetCode, HackerRank, Codeforces to Mock Interview</p>
        </div>
        {state === 'interviewing' && session && (
          <Timer
            duration={getInterviewDurationMs(session.problem.difficulty)}
            onComplete={handleTimeUp}
          />
        )}
      </header>

      <main className="content">
        {state === 'extracting' && (
          <div className="panel">
            <p className="muted">Extracting problem...</p>
          </div>
        )}

        {state === 'ready' && problem && (
          <div className="panel">
            <div className="problem">
              <h2>{problem.title}</h2>
              <p className="difficulty">{problem.difficulty}</p>
              <p className="description">{problem.description.slice(0, 300)}...</p>
            </div>
            <div className="selectors">
              <label>
                Mode
                <select value={mode} onChange={(e) => setMode(e.target.value as InterviewMode)}>
                  <option value="beginner">Beginner</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </label>
              <label>
                Interviewer
                <select value={style} onChange={(e) => setStyle(e.target.value as InterviewStyle)}>
                  <option value="friendly">Friendly</option>
                  <option value="strict">Strict</option>
                </select>
              </label>
            </div>
            <button className="primary" onClick={startInterview}>
              Start Interview
            </button>
            <div className="info">
              <div>Easy 20m, Medium 30m, Hard 60m</div>
              <div>3 questions</div>
              <div>Scored feedback</div>
            </div>
          </div>
        )}

        {state === 'interviewing' && session && (
          <InterviewChat
            session={session}
            onSessionUpdate={setSession}
            onComplete={handleInterviewComplete}
          />
        )}

        {state === 'completed' && session?.score && (
          <ScoreCard session={session} onRetry={extractProblem} />
        )}

        {state === 'error' && (
          <div className="panel">
            <p className="error">{errorMessage || 'Something went wrong.'}</p>
            <button className="secondary" onClick={extractProblem}>
              Retry
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
