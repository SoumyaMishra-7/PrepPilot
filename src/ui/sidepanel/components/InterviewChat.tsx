import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { InterviewSession, ChatMessage, UserAnswer } from '../../../shared/types';
import { sendMessage } from '../../../shared/messaging';
import { updateCurrentSession } from '../../../shared/storage';
import './InterviewChat.css';

interface InterviewChatProps {
  session: InterviewSession;
  onSessionUpdate: (session: InterviewSession) => void;
  onComplete: (session: InterviewSession) => void;
}

const QUESTION_LIMIT = 3;

function InterviewChat({ session, onSessionUpdate, onComplete }: InterviewChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [currentAnswer, setCurrentAnswer] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [codingStarted, setCodingStarted] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isAskingRef = useRef(false);
  const hasAskedInitialRef = useRef(false);
  const lastReviewedCodeHashRef = useRef('');
  const lastSignalHashRef = useRef('');
  const lastCodeLengthRef = useRef(0);
  const lastLiveFeedbackRef = useRef('');
  const lastRunResultKeyRef = useRef('');
  const autoEndedOnSuccessRef = useRef(false);

  const buildRunHint = (verdict: string) => {
    const v = verdict.toLowerCase();
    if (v.includes('wrong answer')) {
      return 'Hint: Dry-run the failing path with smallest and largest inputs. Re-check boundary indices and off-by-one conditions.';
    }
    if (v.includes('runtime error')) {
      return 'Hint: Add guards for empty/null states and validate all index/pointer moves before dereferencing.';
    }
    if (v.includes('time limit exceeded')) {
      return 'Hint: Your complexity is likely too high. Replace nested scans with hashing/two-pointers/prefix techniques.';
    }
    if (v.includes('memory limit exceeded')) {
      return 'Hint: Reduce auxiliary storage. Prefer in-place updates or compressed state.';
    }
    if (v.includes('compile error')) {
      return 'Hint: Fix syntax/type issues first, then run a minimal test path to verify control flow.';
    }
    return 'Hint: Compare expected vs actual behavior on edge cases, then simplify the failing branch.';
  };

  useEffect(() => {
    const chatMessages: ChatMessage[] = [];
    session.questions.forEach((q) => {
      chatMessages.push({
        id: q.id,
        role: 'assistant',
        content: q.text,
        timestamp: q.askedAt,
        type: 'question',
        questionId: q.id
      });

      const answer = session.answers.find(a => a.questionId === q.id);
      if (answer) {
        chatMessages.push({
          id: `answer-${q.id}`,
          role: 'user',
          content: answer.answer,
          timestamp: answer.answeredAt,
          type: 'answer',
          questionId: q.id
        });
      }
    });
    setMessages(chatMessages);

    if (session.questions.length === 0 && !hasAskedInitialRef.current) {
      hasAskedInitialRef.current = true;
      setMessages(prev => [
        ...prev,
        {
          id: `hello-${Date.now()}`,
          role: 'assistant',
          content: 'Hi! I will guide you through the interview. Start with a basic approach, then we will optimize.',
          timestamp: Date.now(),
          type: 'question',
          questionId: 'hello'
        }
      ]);
      askNextQuestion();
    }
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  useEffect(() => {
    if (!codingStarted) return;

    let cancelled = false;
    const pollLiveReview = async () => {
      try {
        const response = await sendMessage<{
          success: boolean;
          unchanged?: boolean;
          codeHash?: string;
          signalHash?: string;
          codeLength?: number;
          feedback?: string;
          runResult?: {
            status: 'success' | 'failed' | 'running' | 'unknown';
            verdict: string;
            platform: string;
            raw: string;
          } | null;
        }>('LIVE_CODE_REVIEW', {
          lastCodeHash: lastReviewedCodeHashRef.current,
          lastSignalHash: lastSignalHashRef.current,
          lastCodeLength: lastCodeLengthRef.current
        });

        if (cancelled || !response.success) return;
        if (response.codeHash) {
          lastReviewedCodeHashRef.current = response.codeHash;
        }
        if (response.signalHash) {
          lastSignalHashRef.current = response.signalHash;
        }
        if (typeof response.codeLength === 'number') {
          lastCodeLengthRef.current = response.codeLength;
        }

        const runResult = response.runResult;
        if (runResult && runResult.status !== 'unknown' && runResult.verdict) {
          const runKey = `${runResult.platform}:${runResult.status}:${runResult.verdict}`;
          if (runKey !== lastRunResultKeyRef.current) {
            lastRunResultKeyRef.current = runKey;
            const verdictPrefix = runResult.status === 'success'
              ? 'Run result: Accepted'
              : runResult.status === 'running'
                ? 'Run result: Running'
                : 'Run result: Not accepted';
            const hint = runResult.status === 'failed'
              ? `\n${buildRunHint(runResult.verdict)}`
              : '';
            const details = runResult.raw ? `\n${runResult.raw}` : '';

            setMessages(prev => [
              ...prev,
              {
                id: `run-${Date.now()}`,
                role: 'assistant',
                content: `${verdictPrefix} (${runResult.platform})${details}.${hint}`,
                timestamp: Date.now(),
                type: 'question',
                questionId: `run-${Date.now()}`
              }
            ]);

            if (runResult.status === 'success' && !autoEndedOnSuccessRef.current) {
              autoEndedOnSuccessRef.current = true;
              setCodingStarted(false);
              setTimeout(() => {
                endInterview();
              }, 250);
            }
          }
        }

        if (response.unchanged || !response.feedback) return;
        if (response.feedback === lastLiveFeedbackRef.current) return;

        lastLiveFeedbackRef.current = response.feedback;
        if (response.feedback.trim() === 'Looks good so far.') return;

        setMessages(prev => [
          ...prev,
          {
            id: `live-${Date.now()}`,
            role: 'assistant',
            content: `Live review:\n${response.feedback}`,
            timestamp: Date.now(),
            type: 'question',
            questionId: `live-${Date.now()}`
          }
        ]);
      } catch (error) {
        // Ignore transient polling errors in coding phase.
      }
    };

    pollLiveReview();
    const interval = setInterval(pollLiveReview, 4000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [codingStarted]);

  const askNextQuestion = async () => {
    if (isAskingRef.current) return;
    if (codingStarted) return;
    isAskingRef.current = true;
    if (session.questions.length >= QUESTION_LIMIT) {
      isAskingRef.current = false;
      await endInterview();
      return;
    }

    setIsLoading(true);
    try {
      const conversationHistory = messages
        .map(m => `${m.role}: ${m.content}`)
        .join('\n');

      const response = await sendMessage<{ success: boolean; question: any; isRetry?: boolean; startCoding?: boolean }>('ASK_QUESTION', {
        conversationHistory
      });

      if (response.success) {
        const question = response.question;
        if (response.startCoding) {
          setCodingStarted(true);
          setMessages(prev => [
            ...prev,
            {
              id: question.id,
              role: 'assistant',
              content: question.text,
              timestamp: question.askedAt,
              type: 'question',
              questionId: question.id
            }
          ]);
          return;
        }
        if (response.isRetry) {
          setMessages(prev => [
            ...prev,
            {
              id: question.id,
              role: 'assistant',
              content: question.text,
              timestamp: question.askedAt,
              type: 'question',
              questionId: question.id
            }
          ]);
        } else {
          const updatedSession = {
            ...session,
            questions: [...session.questions, question]
          };

          onSessionUpdate(updatedSession);
          await updateCurrentSession(updatedSession);

          setMessages(prev => [
            ...prev,
            {
              id: question.id,
              role: 'assistant',
              content: question.text,
              timestamp: question.askedAt,
              type: 'question',
              questionId: question.id
            }
          ]);
        }
      }
    } catch (error) {
      const message = (error as Error).message || 'Failed to fetch question.';
      setMessages(prev => [
        ...prev,
        {
          id: `error-${Date.now()}`,
          role: 'assistant',
          content: `Error: ${message}`,
          timestamp: Date.now(),
          type: 'question',
          questionId: 'error'
        }
      ]);
    } finally {
      setIsLoading(false);
      isAskingRef.current = false;
    }
  };

  const submitAnswer = async () => {
    if (!currentAnswer.trim() || isLoading) return;
    if (codingStarted) return;
    const currentQuestion = session.questions[session.questions.length - 1];
    if (!currentQuestion) return;

    const answer: UserAnswer = {
      questionId: currentQuestion.id,
      answer: currentAnswer.trim(),
      answeredAt: Date.now()
    };

    const existingIndex = session.answers.findIndex(a => a.questionId === answer.questionId);
    const nextAnswers = existingIndex >= 0
      ? session.answers.map((a, i) => (i === existingIndex ? answer : a))
      : [...session.answers, answer];

    const updatedSession = {
      ...session,
      answers: nextAnswers
    };

    onSessionUpdate(updatedSession);
    await updateCurrentSession(updatedSession);

    setMessages(prev => [
      ...prev,
      {
        id: `answer-${answer.questionId}`,
        role: 'user',
        content: answer.answer,
        timestamp: answer.answeredAt,
        type: 'answer',
        questionId: answer.questionId
      }
    ]);
    setCurrentAnswer('');

    setTimeout(() => {
      askNextQuestion();
    }, 600);
  };

  const endInterview = async () => {
    setIsLoading(true);
    try {
      const response = await sendMessage<{ success: boolean; score: any }>('END_INTERVIEW');
      if (response.success) {
        const completedSession: InterviewSession = {
          ...session,
          endedAt: Date.now(),
          completed: true,
          score: response.score
        };
        onComplete(completedSession);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitAnswer();
    }
  };

  return (
    <div className="interview-chat">
      <div className="chat-header">
        <h3>Interview in Progress</h3>
        <p className="question-counter">
          {codingStarted
            ? 'Coding Phase'
            : `Question ${Math.min(session.questions.length + 1, QUESTION_LIMIT)}/${QUESTION_LIMIT}`}
        </p>
      </div>

      <div className="chat-messages">
        {messages.map((message) => (
          <div key={message.id} className={`message ${message.role}`}>
            <div className="message-content">
              <div className="message-role">
                {message.role === 'assistant' ? 'Interviewer' : 'You'}
              </div>
              <div className="message-text">{message.content}</div>
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="message assistant">
            <div className="message-content">
              <div className="message-role">Interviewer</div>
              <div className="loading-indicator">
                <div className="dot-flashing" />
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="chat-input">
        <textarea
          value={currentAnswer}
          onChange={(e) => setCurrentAnswer(e.target.value)}
          onKeyPress={handleKeyPress}
          placeholder={codingStarted
            ? 'Coding phase started. Implement in the platform editor; live review runs without execution.'
            : 'Type your answer here... (Enter to send)'}
          disabled={isLoading || codingStarted}
          rows={3}
        />
        <div className="input-actions">
          <button
            onClick={submitAnswer}
            disabled={!currentAnswer.trim() || isLoading || codingStarted}
            className="send-button"
          >
            Send Answer
          </button>
          <button
            onClick={endInterview}
            className="end-button"
          >
            End Interview
          </button>
        </div>
      </div>
    </div>
  );
}

export default InterviewChat;
