import { InterviewQuestionType } from './types';

export const systemPrompt =
  'You are a strict DSA interviewer. Ask concise, technical questions. One question at a time.';

export const questionPrompts: Record<InterviewQuestionType, string> = {
  basic: 'Ask for a basic, correct approach before any optimization. Keep it high-level and simple.',
  optimized: 'Ask for an optimized approach compared to the basic version. Focus on time/space tradeoffs.',
  optimal: 'Ask for the best/optimal approach. If they already gave it, ask for a short proof or justification.'
};

export const scoringPrompt = `Score strictly and consistently. Use these anchors:
- 0-2: Incorrect, major gaps, no viable approach.
- 3-5: Partial understanding, approach missing key steps or incorrect complexity.
- 6-7: Mostly correct, minor gaps or missed edge cases.
- 8-9: Correct and well explained, minor improvements possible.
- 10: Optimal, clear, and complete.

Return JSON only in this format:
{
  "overall": number,
  "approach": number,
  "complexity": number,
  "edgeCases": number,
  "optimization": number,
  "communication": number,
  "feedback": string,
  "strengths": string[],
  "weaknesses": string[],
  "topWeaknesses": string[],
  "nextActions": string[],
  "recommendedTags": string[]
}

Rules:
- Base scores on the actual answers, not assumptions.
- If a core part is missing or wrong, keep the score <= 5 for that category.
- Provide 2-4 concrete strengths and 2-4 concrete weaknesses.
- topWeaknesses must have exactly 3 concise items.
- nextActions must have exactly 5 concrete practice actions.
- recommendedTags should be 3-6 coding-problem tags relevant to the problem.
- feedback must be specific and actionable (2-4 sentences).`;

export const evaluationPrompt = `You are a strict interviewer. Decide if the candidate's answer correctly addresses the latest question.
Return JSON only in this format:
{
  "correct": boolean,
  "readyToCode": boolean,
  "hint": string
}
Rules:
- Set "readyToCode" to true only when the answer is satisfactory and the approach is correct enough to start implementation.
- If incorrect or incomplete, provide a short, actionable hint.
- If correct and readyToCode is true, set hint to an empty string.`;
