export type MessageType =
  | 'EXTRACT_PROBLEM'
  | 'PROBLEM_EXTRACTED'
  | 'LEETCODE_PAGE_LOADED'
  | 'START_INTERVIEW'
  | 'ASK_QUESTION'
  | 'LIVE_CODE_REVIEW'
  | 'END_INTERVIEW'
  | 'GET_SESSIONS'
  | 'SESSIONS_DATA'
  | 'ERROR';

export interface Message<T = any> {
  type: MessageType;
  payload?: T;
  error?: string;
}

export async function sendMessage<T = any>(type: MessageType, payload?: any): Promise<T> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type, payload }, (response) => {
      if (chrome.runtime.lastError) {
        reject(chrome.runtime.lastError);
      } else if (response?.error) {
        reject(new Error(response.error));
      } else {
        resolve(response);
      }
    });
  });
}
