import { LeetCodeProblem } from '../../shared/types';

const getText = (el: Element | null) => (el ? el.textContent?.trim() || '' : '');

const normalizeDifficulty = (raw: string): LeetCodeProblem['difficulty'] => {
  const text = raw.toLowerCase();
  if (text.includes('easy')) return 'Easy';
  if (text.includes('medium')) return 'Medium';
  if (text.includes('hard')) return 'Hard';
  return 'Unknown';
};

const extractLeetCode = (): LeetCodeProblem => {
  const titleEl = document.querySelector('div[data-cy="question-title"]')
    || document.querySelector('h1')
    || document.querySelector('[class*="title"] h4');

  const descriptionEl = document.querySelector('[data-track-load="description_content"]')
    || document.querySelector('[class*="content__"]')
    || document.querySelector('[class*="question-content"]');

  const difficultyEl = document.querySelector('[class*="difficulty"]');

  return {
    title: getText(titleEl) || 'Unknown Problem',
    description: getText(descriptionEl) || 'No description found.',
    difficulty: normalizeDifficulty(getText(difficultyEl)),
    url: window.location.href
  };
};

const extractHackerRank = (): LeetCodeProblem => {
  const titleEl = document.querySelector('h1.challenge-title')
    || document.querySelector('[data-analytics="ChallengeTitle"]')
    || document.querySelector('h1');

  const descriptionEl = document.querySelector('.challenge_problem_statement')
    || document.querySelector('.challenge-body-html')
    || document.querySelector('#problem-statement')
    || document.querySelector('.problem-statement');

  const difficultyEl = document.querySelector('[data-analytics="ChallengeDifficulty"]')
    || document.querySelector('.difficulty');

  return {
    title: getText(titleEl) || 'Unknown Problem',
    description: getText(descriptionEl) || 'No description found.',
    difficulty: normalizeDifficulty(getText(difficultyEl)),
    url: window.location.href
  };
};

const extractCodeforces = (): LeetCodeProblem => {
  const titleEl = document.querySelector('.problem-statement .title')
    || document.querySelector('.title');

  const descriptionEl = document.querySelector('.problem-statement');

  return {
    title: getText(titleEl) || 'Unknown Problem',
    description: getText(descriptionEl) || 'No description found.',
    difficulty: 'Unknown',
    url: window.location.href
  };
};

export function extractProblem(): LeetCodeProblem {
  const url = window.location.href;
  if (url.includes('leetcode.com/problems/')) return extractLeetCode();
  if (url.includes('hackerrank.com/challenges/')) return extractHackerRank();
  if (url.includes('codeforces.com/problemset/problem/') || url.includes('codeforces.com/contest/')) {
    return extractCodeforces();
  }

  return {
    title: 'Unknown Problem',
    description: 'No description found.',
    difficulty: 'Unknown',
    url
  };
}
