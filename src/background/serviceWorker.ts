import { Message, MessageType } from '../shared/messaging';
import {
  InterviewMode,
  InterviewQuestion,
  InterviewScore,
  InterviewSession,
  InterviewQuestionType,
  InterviewStyle
} from '../shared/types';
import { getCurrentSession, setCurrentSession, saveInterviewSession } from '../shared/storage';
import { evaluationPrompt, questionPrompts, scoringPrompt, systemPrompt } from '../shared/prompts';

const GROQ_API_KEY = import.meta.env.VITE_GROQ_API_KEY as string | undefined;
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

const QUESTION_FLOW: InterviewQuestionType[] = [
  'basic',
  'optimized',
  'optimal'
];

function isSupportedProblemUrl(url: string | undefined) {
  if (!url) return false;
  return url.includes('leetcode.com/problems/')
    || url.includes('hackerrank.com/challenges/')
    || url.includes('hackerrank.com/contests/')
    || url.includes('codeforces.com/problemset/problem/')
    || /codeforces\.com\/contest\/\d+\/problem\/[A-Za-z0-9]+/.test(url);
}

async function enableAndOpenSidePanelForTab(tabId: number, url?: string) {
  if (!chrome.sidePanel) return;
  if (!isSupportedProblemUrl(url)) return;
  try {
    await chrome.sidePanel.setOptions({
      tabId,
      path: 'src/ui/sidepanel/index.html',
      enabled: true
    });
  } catch (_error) {
    // no-op
  }

  try {
    await chrome.sidePanel.open({ tabId });
  } catch (_error) {
    // Some Chrome versions restrict programmatic open; keep panel enabled.
  }
}

function hashString(input: string) {
  let hash = 5381;
  for (let i = 0; i < input.length; i += 1) {
    hash = ((hash << 5) + hash) + input.charCodeAt(i);
  }
  return (hash >>> 0).toString(16);
}

async function callOpenAI(messages: Array<{ role: string; content: string }>, temperature = 0.5) {
  if (!GROQ_API_KEY) {
    throw new Error('Groq API key not configured');
  }

  const response = await fetch(GROQ_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${GROQ_API_KEY}`
    },
    body: JSON.stringify({
      model: 'llama-3.1-8b-instant',
      messages,
      temperature,
      max_tokens: 550
    })
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Groq error: ${response.status} ${text}`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content?.trim() || '';
}

async function evaluateAnswer(
  problem: string,
  lastQuestion: string,
  lastAnswer: string,
  mode: InterviewMode
): Promise<{ correct: boolean; readyToCode: boolean; hint: string }> {
  const modeRule = mode === 'beginner'
    ? 'Be supportive; accept mostly-correct answers with minor gaps.'
    : mode === 'hard'
      ? 'Be strict; require crisp complexity and edge-case reasoning.'
      : 'Be moderately strict.';

  const prompt = `Problem:
${problem}

Latest question:
${lastQuestion}

Candidate answer:
${lastAnswer}

Strictness:
${modeRule}

${evaluationPrompt}`;

  const response = await callOpenAI([
    { role: 'system', content: 'You are a strict interviewer. Return JSON only.' },
    { role: 'user', content: prompt }
  ], 0);

  try {
    const parsed = JSON.parse(response);
    return {
      correct: Boolean(parsed.correct),
      readyToCode: Boolean(parsed.readyToCode),
      hint: typeof parsed.hint === 'string' ? parsed.hint : ''
    };
  } catch (_error) {
    return {
      correct: false,
      readyToCode: false,
      hint: 'Please reconsider your approach and address the key requirements.'
    };
  }
}

async function askQuestion(
  problem: string,
  questionType: InterviewQuestionType,
  conversationHistory: string,
  mode: InterviewMode,
  style: InterviewStyle
) {
  const styleRule = style === 'friendly'
    ? 'Tone: friendly, concise, constructive.'
    : 'Tone: strict, concise, technical.';

  const modeRule = mode === 'beginner'
    ? 'Difficulty: beginner level. Keep it scaffolded.'
    : mode === 'hard'
      ? 'Difficulty: hard level. Push tradeoffs and rigor.'
      : 'Difficulty: medium level.';

  const prompt = `${questionPrompts[questionType]}

Problem:
${problem}

Conversation so far:
${conversationHistory}

${styleRule}
${modeRule}

Ask one question only.`;

  return callOpenAI([
    { role: 'system', content: systemPrompt },
    { role: 'user', content: prompt }
  ]);
}

function toInterviewScore(parsed: any): InterviewScore {
  return {
    overall: Number(parsed.overall) || 50,
    approach: Number(parsed.approach) || 5,
    complexity: Number(parsed.complexity) || 5,
    edgeCases: Number(parsed.edgeCases) || 5,
    optimization: Number(parsed.optimization) || 5,
    communication: Number(parsed.communication) || 5,
    feedback: typeof parsed.feedback === 'string' ? parsed.feedback : 'Evaluation failed. Please try again.',
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths.slice(0, 4).map(String) : [],
    weaknesses: Array.isArray(parsed.weaknesses) ? parsed.weaknesses.slice(0, 4).map(String) : [],
    topWeaknesses: Array.isArray(parsed.topWeaknesses)
      ? parsed.topWeaknesses.slice(0, 3).map(String)
      : [
        'Needs clearer approach explanation',
        'Edge cases were under-specified',
        'Complexity tradeoffs were not explicit'
      ],
    nextActions: Array.isArray(parsed.nextActions)
      ? parsed.nextActions.slice(0, 5).map(String)
      : [
        'Write brute-force then optimize for two problems.',
        'State time and space complexity before coding.',
        'List at least three edge cases before implementation.',
        'Dry-run with one custom test.',
        'Track loop invariants while coding.'
      ],
    recommendedTags: Array.isArray(parsed.recommendedTags)
      ? parsed.recommendedTags.slice(0, 6).map(String)
      : ['Arrays', 'Hash Map', 'Two Pointers'],
    generatedAt: Date.now()
  };
}

async function evaluateInterview(
  problem: string,
  questions: string[],
  answers: string[],
  mode: InterviewMode
): Promise<InterviewScore> {
  const strictness = mode === 'beginner'
    ? 'Score with beginner-friendly tolerance.'
    : mode === 'hard'
      ? 'Score strictly with high expectations.'
      : 'Score with moderate strictness.';

  const qa = questions.map((q, i) => `Q${i + 1}: ${q}\nA${i + 1}: ${answers[i] || 'No answer'}`).join('\n\n');

  const prompt = `Evaluate this interview strictly.

Problem:
${problem}

Questions and Answers:
${qa}

Scoring mode:
${strictness}

${scoringPrompt}`;

  const response = await callOpenAI([
    { role: 'system', content: 'You are a strict interview evaluator. Return JSON only.' },
    { role: 'user', content: prompt }
  ], 0.2);

  try {
    const parsed = JSON.parse(response);
    return toInterviewScore(parsed);
  } catch (_error) {
    return toInterviewScore({});
  }
}

function isNoReceiverError(error: unknown) {
  const message = String(error || '');
  return message.includes('Receiving end does not exist')
    || message.includes('Could not establish connection');
}

async function ensureContentScript(tabId: number) {
  const manifest = chrome.runtime.getManifest();
  const contentScriptPath = manifest.content_scripts?.[0]?.js?.[0];
  if (!contentScriptPath) return;
  await chrome.scripting.executeScript({
    target: { tabId },
    files: [contentScriptPath]
  });
}

async function sendMessageToActiveTab(type: MessageType, payload?: any) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error('Active tab not found');

  try {
    return await chrome.tabs.sendMessage(tab.id, { type, payload });
  } catch (error) {
    if (!isNoReceiverError(error)) throw error;
    await ensureContentScript(tab.id);
    return chrome.tabs.sendMessage(tab.id, { type, payload });
  }
}

async function extractProblemDirectlyFromActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error('Active tab not found');

  const results = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    world: 'MAIN',
    func: () => {
      const getText = (el: Element | null) => (el ? el.textContent?.trim() || '' : '');
      const normalizeDifficulty = (raw: string) => {
        const text = raw.toLowerCase();
        if (text.includes('easy')) return 'Easy';
        if (text.includes('medium')) return 'Medium';
        if (text.includes('hard')) return 'Hard';
        return 'Unknown';
      };

      const url = window.location.href;

      const extractLeetCode = () => {
        const titleEl = document.querySelector('div[data-cy="question-title"]')
          || document.querySelector('h1')
          || document.querySelector('[class*="title"] h4');
        const descriptionEl = document.querySelector('[data-track-load="description_content"]')
          || document.querySelector('[class*="content__"]')
          || document.querySelector('[class*="question-content"]');
        const difficultyEl = document.querySelector('[class*="difficulty"]');
        return {
          title: getText(titleEl) || document.title || 'Unknown Problem',
          description: getText(descriptionEl) || 'No description found.',
          difficulty: normalizeDifficulty(getText(difficultyEl)),
          url
        };
      };

      const extractHackerRank = () => {
        const titleEl = document.querySelector('h1.challenge-title')
          || document.querySelector('[data-analytics="ChallengeTitle"]')
          || document.querySelector('.challenge-name')
          || document.querySelector('h1');
        const descriptionEl = document.querySelector('.challenge_problem_statement')
          || document.querySelector('.challenge-body-html')
          || document.querySelector('#problem-statement')
          || document.querySelector('.problem-statement')
          || document.querySelector('[data-analytics="ChallengeProblemStatement"]');
        const difficultyEl = document.querySelector('[data-analytics="ChallengeDifficulty"]')
          || document.querySelector('.difficulty');

        return {
          title: getText(titleEl) || document.title || 'Unknown Problem',
          description: getText(descriptionEl) || 'No description found.',
          difficulty: normalizeDifficulty(getText(difficultyEl)),
          url
        };
      };

      const extractCodeforces = () => {
        const titleEl = document.querySelector('.problem-statement .title') || document.querySelector('.title');
        const descriptionEl = document.querySelector('.problem-statement');
        return {
          title: getText(titleEl) || document.title || 'Unknown Problem',
          description: getText(descriptionEl) || 'No description found.',
          difficulty: 'Unknown',
          url
        };
      };

      if (url.includes('leetcode.com/problems/')) return extractLeetCode();
      if (url.includes('hackerrank.com/challenges/') || url.includes('hackerrank.com/contests/')) return extractHackerRank();
      if (url.includes('codeforces.com/problemset/problem/') || url.includes('codeforces.com/contest/')) return extractCodeforces();

      return {
        title: document.title || 'Unknown Problem',
        description: 'No description found.',
        difficulty: 'Unknown',
        url
      };
    }
  } as any);

  return results?.[0]?.result;
}

async function getEditorCodeFromActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error('Active tab not found');

  const results = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    world: 'MAIN',
    func: () => {
      try {
        const win = window as any;
        const models = win?.monaco?.editor?.getModels?.();
        if (Array.isArray(models) && models.length > 0 && typeof models[0]?.getValue === 'function') {
          const code = models[0].getValue();
          if (typeof code === 'string') return code;
        }

        const textArea = document.querySelector('textarea.inputarea, textarea') as HTMLTextAreaElement | null;
        return textArea?.value || '';
      } catch (_error) {
        return '';
      }
    }
  } as any);

  return typeof results?.[0]?.result === 'string' ? results[0].result : '';
}

function countMatches(text: string, pattern: RegExp) {
  const matches = text.match(pattern);
  return matches ? matches.length : 0;
}

function signalHashForMeaningfulChange(code: string) {
  const normalized = code.replace(/\s+/g, ' ').trim();
  const hasFunctionSignature = /(function\s+\w+\s*\([^)]*\)\s*\{|(?:const|let|var)\s+\w+\s*=\s*\([^)]*\)\s*=>\s*\{?|class\s+\w+)/.test(code);
  const loopCount = countMatches(code, /\b(for|while)\b/g);
  const branchCount = countMatches(code, /\b(if|else if|switch|case)\b/g);
  const returnCount = countMatches(code, /\breturn\b/g);
  const lineCount = code.split('\n').filter(l => l.trim()).length;

  const signal = `${hasFunctionSignature ? 1 : 0}|${loopCount}|${branchCount}|${returnCount}|${lineCount}|${normalized.slice(0, 120)}`;
  return hashString(signal);
}

type RunResult = {
  status: 'success' | 'failed' | 'running' | 'unknown';
  verdict: string;
  platform: string;
  raw: string;
};

function normalizeRunResult(text: string, platform: string): RunResult {
  const t = text.toLowerCase();
  const raw = text.trim().slice(0, 220);

  if (t.includes('running') || t.includes('judging') || t.includes('pending')) {
    return { status: 'running', verdict: 'Running', platform, raw };
  }

  if (
    t.includes('accepted')
    || t.includes('all test cases passed')
    || t.includes('passed all test cases')
    || t.includes('success')
  ) {
    return { status: 'success', verdict: 'Accepted', platform, raw };
  }

  if (t.includes('wrong answer')) {
    return { status: 'failed', verdict: 'Wrong Answer', platform, raw };
  }
  if (t.includes('runtime error')) {
    return { status: 'failed', verdict: 'Runtime Error', platform, raw };
  }
  if (t.includes('time limit exceeded')) {
    return { status: 'failed', verdict: 'Time Limit Exceeded', platform, raw };
  }
  if (t.includes('memory limit exceeded')) {
    return { status: 'failed', verdict: 'Memory Limit Exceeded', platform, raw };
  }
  if (t.includes('compile error') || t.includes('compilation error')) {
    return { status: 'failed', verdict: 'Compile Error', platform, raw };
  }

  if (
    t.includes('output limit exceeded')
    || t.includes('failed')
  ) {
    return { status: 'failed', verdict: 'Failed', platform, raw };
  }

  return { status: 'unknown', verdict: '', platform, raw };
}

async function getRunResultFromActiveTab(): Promise<RunResult | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return null;

  const results = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    world: 'MAIN',
    func: () => {
      const url = window.location.href;
      const platform = url.includes('leetcode.com')
        ? 'leetcode'
        : url.includes('hackerrank.com')
          ? 'hackerrank'
          : url.includes('codeforces.com')
            ? 'codeforces'
            : 'unknown';

      const read = (selectors: string[]) => {
        for (const s of selectors) {
          const el = document.querySelector(s);
          const text = el?.textContent?.trim();
          if (text) return text;
        }
        return '';
      };

      if (platform === 'leetcode') {
        const text = read([
          '[data-e2e-locator*="result"]',
          '[data-e2e-locator*="submission-result"]',
          '[class*="result"] [class*="title"]',
          '[class*="result"]',
          '[role="status"]'
        ]);
        return { platform, text };
      }

      if (platform === 'hackerrank') {
        const text = read([
          '[data-analytics="submission-result"]',
          '[class*="submission"] [class*="status"]',
          '[class*="testcase"] [class*="status"]',
          '[class*="result"]',
          '[role="status"]'
        ]);
        return { platform, text };
      }

      if (platform === 'codeforces') {
        const text = read([
          '.submissionVerdictWrapper',
          '.verdict-accepted',
          '.verdict-rejected',
          '.status-verdict',
          '.verdict'
        ]);
        return { platform, text };
      }

      return { platform, text: '' };
    }
  } as any);

  const payload = results?.[0]?.result as { platform?: string; text?: string } | undefined;
  if (!payload) return null;
  return normalizeRunResult(payload.text || '', payload.platform || 'unknown');
}

async function reviewLiveCode(problem: string, code: string) {
  const prompt = `You are doing live code review without running the code.

Problem:
${problem}

Candidate code:
\`\`\`
${code.slice(0, 12000)}
\`\`\`

Return JSON only in this format:
{
  "looksGood": boolean,
  "issues": [
    {
      "issue": string,
      "whyItMatters": string,
      "minimalFix": string,
      "edgeCaseExample": string
    }
  ]
}

Rules:
- Max 4 issues.
- If no important issue, set looksGood=true and issues=[].
- Keep each field concise and actionable.`;

  return callOpenAI([
    { role: 'system', content: 'You are a strict but concise DSA code reviewer.' },
    { role: 'user', content: prompt }
  ], 0.2);
}

function formatLiveReviewFeedback(raw: string) {
  try {
    const parsed = JSON.parse(raw);
    if (parsed.looksGood || !Array.isArray(parsed.issues) || parsed.issues.length === 0) {
      return 'Looks good so far.';
    }

    const lines = parsed.issues.slice(0, 4).map((item: any, index: number) =>
      `${index + 1}. Issue: ${item.issue || 'N/A'}\nWhy it matters: ${item.whyItMatters || 'N/A'}\nMinimal fix: ${item.minimalFix || 'N/A'}\nExample edge case: ${item.edgeCaseExample || 'N/A'}`
    );
    return lines.join('\n\n');
  } catch (_error) {
    return 'Looks good so far.';
  }
}

chrome.runtime.onMessage.addListener((message: Message, sender, sendResponse) => {
  (async () => {
    try {
      switch (message.type) {
        case 'LEETCODE_PAGE_LOADED': {
          const tabId = sender.tab?.id;
          if (tabId) {
            await enableAndOpenSidePanelForTab(tabId, sender.tab?.url);
          }
          sendResponse({ success: true });
          break;
        }
        case 'EXTRACT_PROBLEM': {
          try {
            const response = await sendMessageToActiveTab('EXTRACT_PROBLEM');
            sendResponse(response);
          } catch (_error) {
            const problem = await extractProblemDirectlyFromActiveTab();
            sendResponse({ type: 'PROBLEM_EXTRACTED', problem });
          }
          break;
        }

        case 'START_INTERVIEW': {
          const session: InterviewSession = {
            id: Date.now().toString(),
            problem: message.payload.problem,
            mode: message.payload.mode || 'medium',
            style: message.payload.style || 'strict',
            startedAt: Date.now(),
            questions: [],
            answers: [],
            completed: false
          };
          await setCurrentSession(session);
          sendResponse({ success: true, sessionId: session.id });
          break;
        }

        case 'ASK_QUESTION': {
          const session = await getCurrentSession();
          if (!session) {
            sendResponse({ error: 'No active session' });
            break;
          }

          const lastQuestion = session.questions[session.questions.length - 1];
          const lastAnswer = session.answers[session.answers.length - 1];
          if (lastQuestion && lastAnswer && lastAnswer.questionId === lastQuestion.id) {
            const evaluation = await evaluateAnswer(
              session.problem.description,
              lastQuestion.text,
              lastAnswer.answer,
              session.mode || 'medium'
            );
            if (!evaluation.correct) {
              const hintText = evaluation.hint?.trim() || 'Try a simpler approach and be explicit about your steps.';
              sendResponse({
                success: true,
                isRetry: true,
                question: {
                  id: Date.now().toString(),
                  text: `Hint: ${hintText}\nPlease revise your answer to the previous question.`,
                  type: lastQuestion.type,
                  askedAt: Date.now()
                }
              });
              break;
            }

            if (evaluation.readyToCode) {
              sendResponse({
                success: true,
                startCoding: true,
                question: {
                  id: Date.now().toString(),
                  text: `Your approach is satisfactory. Start coding in the platform editor now.

A) Live code review (no execution)
Read the code you type and give real-time feedback: bugs, missing edge cases, complexity issues, wrong loops/indices, etc.

Pros: Works even before Run/Submit. Feels real-time.
Cons: Best-effort (LLM does not truly run the code).`,
                  type: lastQuestion.type,
                  askedAt: Date.now()
                }
              });
              break;
            }
          }

          const questionType = QUESTION_FLOW[session.questions.length] || 'optimal';
          const conversationHistory = message.payload.conversationHistory || '';
          const questionText = await askQuestion(
            session.problem.description,
            questionType,
            conversationHistory,
            session.mode || 'medium',
            session.style || 'strict'
          );

          const question: InterviewQuestion = {
            id: Date.now().toString(),
            text: questionText,
            type: questionType,
            askedAt: Date.now()
          };

          session.questions.push(question);
          await setCurrentSession(session);
          sendResponse({ success: true, question });
          break;
        }

        case 'LIVE_CODE_REVIEW': {
          const session = await getCurrentSession();
          if (!session) {
            sendResponse({ error: 'No active session' });
            break;
          }

          const runResult = await getRunResultFromActiveTab();
          const code = (await getEditorCodeFromActiveTab()).trim();
          if (!code) {
            sendResponse({
              success: true,
              unchanged: true,
              codeHash: '',
              signalHash: '',
              codeLength: 0,
              runResult
            });
            break;
          }

          const codeHash = hashString(code);
          const signalHash = signalHashForMeaningfulChange(code);
          const codeLength = code.length;

          if (message.payload?.lastCodeHash && message.payload.lastCodeHash === codeHash) {
            sendResponse({ success: true, unchanged: true, codeHash, signalHash, codeLength, runResult });
            break;
          }

          if (
            message.payload?.lastSignalHash
            && message.payload.lastSignalHash === signalHash
            && typeof message.payload?.lastCodeLength === 'number'
            && Math.abs(codeLength - message.payload.lastCodeLength) < 30
          ) {
            sendResponse({ success: true, unchanged: true, codeHash, signalHash, codeLength, runResult });
            break;
          }

          const rawFeedback = await reviewLiveCode(session.problem.description, code);
          const feedback = formatLiveReviewFeedback(rawFeedback);

          sendResponse({
            success: true,
            unchanged: false,
            codeHash,
            signalHash,
            codeLength,
            feedback,
            runResult
          });
          break;
        }

        case 'END_INTERVIEW': {
          const session = await getCurrentSession();
          if (!session) {
            sendResponse({ error: 'No active session' });
            break;
          }

          session.endedAt = Date.now();
          session.completed = true;

          const questions = session.questions.map(q => q.text);
          const answers = session.answers.map(a => a.answer);
          session.score = await evaluateInterview(
            session.problem.description,
            questions,
            answers,
            session.mode || 'medium'
          );

          await saveInterviewSession(session);
          await setCurrentSession(null);
          sendResponse({ success: true, score: session.score });
          break;
        }

        case 'GET_SESSIONS': {
          const sessions = await chrome.storage.local.get(['interview_sessions']);
          sendResponse({ success: true, sessions: sessions.interview_sessions || [] });
          break;
        }

        default:
          sendResponse({ error: 'Unknown message type' });
      }
    } catch (error) {
      sendResponse({ error: (error as Error).message });
    }
  })();

  return true;
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ interview_sessions: [] });
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (!tab.active) return;
  const nextUrl = changeInfo.url || tab.url;
  if (!isSupportedProblemUrl(nextUrl)) return;
  if (changeInfo.status && changeInfo.status !== 'complete') return;
  await enableAndOpenSidePanelForTab(tabId, nextUrl);
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const tab = await chrome.tabs.get(tabId);
  await enableAndOpenSidePanelForTab(tabId, tab.url);
});
