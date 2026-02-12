import { extractProblem } from './platform/extractor';
import { Message } from '../shared/messaging';

console.log('[AI Interview Mode] Content script loaded');

const isProblemUrl = (url: string) =>
  url.includes('leetcode.com/problems/')
  || url.includes('hackerrank.com/challenges/')
  || url.includes('hackerrank.com/contests/')
  || url.includes('codeforces.com/problemset/problem/')
  || url.includes('codeforces.com/contest/');

let lastUrl = window.location.href;
const notifyIfProblemPage = (url: string) => {
  if (isProblemUrl(url)) {
    chrome.runtime.sendMessage({ type: 'LEETCODE_PAGE_LOADED' });
  }
};

notifyIfProblemPage(lastUrl);

setInterval(() => {
  if (window.location.href !== lastUrl) {
    lastUrl = window.location.href;
    notifyIfProblemPage(lastUrl);
  }
}, 500);

chrome.runtime.onMessage.addListener((message: Message, _sender, sendResponse) => {
  if (message.type === 'EXTRACT_PROBLEM') {
    const problem = extractProblem();
    sendResponse({ type: 'PROBLEM_EXTRACTED', problem });
  }
  return true;
});
