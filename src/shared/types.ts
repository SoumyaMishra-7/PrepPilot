export type InterviewQuestionType =
  | 'basic'
  | 'optimized'
  | 'optimal';

export type InterviewMode = 'beginner' | 'medium' | 'hard';
export type InterviewStyle = 'friendly' | 'strict';

export interface LeetCodeProblem {
  title: string;
  description: string;
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Unknown';
  url: string;
}

export interface InterviewQuestion {
  id: string;
  text: string;
  type: InterviewQuestionType;
  askedAt: number;
}

export interface UserAnswer {
  questionId: string;
  answer: string;
  answeredAt: number;
}

export interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  content: string;
  timestamp: number;
  type: 'question' | 'answer';
  questionId: string;
}

export interface InterviewScore {
  overall: number;
  approach: number;
  complexity: number;
  edgeCases: number;
  optimization: number;
  communication: number;
  feedback: string;
  strengths: string[];
  weaknesses: string[];
  topWeaknesses: string[];
  nextActions: string[];
  recommendedTags: string[];
  generatedAt: number;
}

export interface InterviewSession {
  id: string;
  problem: LeetCodeProblem;
  mode: InterviewMode;
  style: InterviewStyle;
  startedAt: number;
  endedAt?: number;
  questions: InterviewQuestion[];
  answers: UserAnswer[];
  completed: boolean;
  score?: InterviewScore;
}
