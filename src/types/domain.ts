export const QUESTION_TYPES = [
  'single_blank', 
  'single_passage', 
  'multi_passage', 
  'passage_blank',
] as const;
export type QuestionType = ( typeof QUESTION_TYPES)[number];

export const CHOICE_KEYS = ['A', 'B', 'C', 'D'] as const;
export type ChoiceKey = ( typeof CHOICE_KEYS)[number];

export const  DOC_TYPES = [
  'email', 
  'article', 
  'notice', 
  'table', 
  'chat'
] as const;
export type DocType = ( typeof DOC_TYPES)[number];

export interface EvidenceRef {
  passageId?: string; // 単一文書や未指定時は undefined、複数文書時は 'P001' 等
  quote: string;
}

export interface Question {
  id: string;              // 例: S01-Q01
  setNo: number;
  qNo: number;
  type: QuestionType;
  category: string;
  passageIds: string[];    // 短文穴埋めは []
  question: string;
  choices: Record<ChoiceKey, string>;
  answer: ChoiceKey;
  translation: string;
  explanation: string;
  evidences: EvidenceRef[]; // CSVの evidence 列が空なら []
}

export interface Passage {
  passageId: string;       // 例: P001
  docType: DocType;
  title: string;
  content: string;
  translation: string;
}

export interface StudyLog {
  id?: number;             // 自動採番
  sessionId: string;       // 演習セッション単位でグルーピング
  questionId: string;      // Question.id と紐づけ
  selectedKey: ChoiceKey;
  isCorrect: boolean;
  elapsedMs: number;
  answeredAt: number;      // Unix timestamp
}

export const STUDY_SESSION_MODES = ['set', 'review_wrong', 'bookmark', 'category'] as const;
export type StudySessionMode = (typeof STUDY_SESSION_MODES)[number];

export const STUDY_SESSION_STATUSES = ['in_progress', 'completed', 'abandoned'] as const;
export type StudySessionStatus = (typeof STUDY_SESSION_STATUSES)[number];

export const CLEAR_ACCURACY_THRESHOLD = 0.95;

export interface StudySession {
  sessionId: string;       // 主キー (crypto.randomUUID())
  mode: StudySessionMode;
  status: StudySessionStatus;
  setNo?: number;          // mode === 'set' のときに設定
  category?: string;       // mode === 'category' のときに設定
  totalQuestions: number;
  correctCount: number;
  elapsedMs: number;
  startedAt: number;       // Unix timestamp
  completedAt?: number;    // status === 'completed' のときに設定
}

export interface Bookmark {
  questionId: string;      // 主キー
  createdAt: number;
}

export interface QuizUnit {
  unitId: string;
  setNo?: number; // セット横断復習に対応するため optional
  type: QuestionType;
  passages: Passage[];
  questions: Question[];
}