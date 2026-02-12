import { InterviewSession } from './types';

const CURRENT_SESSION_KEY = 'current_session';
const SESSIONS_KEY = 'interview_sessions';

export async function getCurrentSession(): Promise<InterviewSession | null> {
  const data = await chrome.storage.local.get([CURRENT_SESSION_KEY]);
  return data[CURRENT_SESSION_KEY] || null;
}

export async function setCurrentSession(session: InterviewSession | null): Promise<void> {
  if (!session) {
    await chrome.storage.local.remove([CURRENT_SESSION_KEY]);
    return;
  }
  await chrome.storage.local.set({ [CURRENT_SESSION_KEY]: session });
}

export async function updateCurrentSession(partial: Partial<InterviewSession>): Promise<void> {
  const existing = await getCurrentSession();
  if (!existing) return;
  const updated = { ...existing, ...partial };
  await setCurrentSession(updated);
}

export async function getSessions(): Promise<InterviewSession[]> {
  const data = await chrome.storage.local.get([SESSIONS_KEY]);
  return data[SESSIONS_KEY] || [];
}

export async function saveInterviewSession(session: InterviewSession): Promise<void> {
  const sessions = await getSessions();
  sessions.unshift(session);
  await chrome.storage.local.set({ [SESSIONS_KEY]: sessions.slice(0, 20) });
}
