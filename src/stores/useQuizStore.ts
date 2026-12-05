import { create } from 'zustand';
import { studyLogRepository, studySessionRepository } from '@/db/repositories';
import { shuffleChoiceKeys, type RandomFn } from '@/lib/shuffle';
import { buildQuizUnits } from '@/lib/unitBuilder';
import {
  CHOICE_KEYS,
  type ChoiceKey,
  type Passage,
  type Question,
  type QuizUnit,
  type StudySessionMode,
} from '@/types/domain';

export interface AnswerRecord {
  selectedKey: ChoiceKey;
  isCorrect: boolean;
  elapsedMs: number;
}

export interface StartQuizSessionOptions {
  mode: StudySessionMode;
  title: string;
  questions: readonly Question[];
  passages?: readonly Passage[];
  setNo?: number;
  category?: string;
  shuffleChoices: boolean;
  rng?: RandomFn;
}

interface QuizStoreState {
  status: 'idle' | 'active' | 'completed';
  sessionId: string | null;
  mode: StudySessionMode | null;
  title: string;
  setNo: number | undefined;
  category: string | undefined;
  units: QuizUnit[];
  currentUnitIndex: number;
  currentQuestionIndex: number;
  totalQuestions: number;
  /** questionId -> セッション開始時に固定された選択肢表示順（要素は元の ChoiceKey） */
  choiceOrders: Record<string, ChoiceKey[]>;
  /** questionId -> 解答結果（selectedKey は必ず元の ChoiceKey） */
  answers: Record<string, AnswerRecord>;
  startedAt: number | null;
  questionStartedAt: number | null;
  isSubmitting: boolean;

  startSession: (options: StartQuizSessionOptions) => Promise<string>;
  submitAnswer: (questionId: string, selectedKey: ChoiceKey) => Promise<void>;
  nextQuestion: () => Promise<string | null>;
  abandonSession: () => Promise<void>;
  reset: () => void;
}

const INITIAL_STATE = {
  status: 'idle' as const,
  sessionId: null,
  mode: null,
  title: '',
  setNo: undefined,
  category: undefined,
  units: [] as QuizUnit[],
  currentUnitIndex: 0,
  currentQuestionIndex: 0,
  totalQuestions: 0,
  choiceOrders: {} as Record<string, ChoiceKey[]>,
  answers: {} as Record<string, AnswerRecord>,
  startedAt: null,
  questionStartedAt: null,
  isSubmitting: false,
};

export function getOverallQuestionIndex(
  units: readonly QuizUnit[],
  currentUnitIndex: number,
  currentQuestionIndex: number
): number {
  let offset = 0;
  for (let i = 0; i < currentUnitIndex; i++) {
    offset += units[i]?.questions.length ?? 0;
  }
  return offset + currentQuestionIndex;
}

export const useQuizStore = create<QuizStoreState>((set, get) => ({
  ...INITIAL_STATE,

  async startSession(options) {
    const units = buildQuizUnits(options.questions, options.passages ?? []);
    if (units.length === 0) {
      throw new Error('Cannot start a quiz session with 0 questions.');
    }

    const totalQuestions = units.reduce((sum, u) => sum + u.questions.length, 0);
    const now = Date.now();
    const session = await studySessionRepository.start({
      mode: options.mode,
      totalQuestions,
      ...(options.setNo !== undefined ? { setNo: options.setNo } : {}),
      ...(options.category !== undefined ? { category: options.category } : {}),
      startedAt: now,
    });

    const choiceOrders: Record<string, ChoiceKey[]> = {};
    for (const unit of units) {
      for (const q of unit.questions) {
        choiceOrders[q.id] = options.shuffleChoices
          ? shuffleChoiceKeys(options.rng)
          : [...CHOICE_KEYS];
      }
    }

    set({
      status: 'active',
      sessionId: session.sessionId,
      mode: options.mode,
      title: options.title,
      setNo: options.setNo,
      category: options.category,
      units,
      currentUnitIndex: 0,
      currentQuestionIndex: 0,
      totalQuestions,
      choiceOrders,
      answers: {},
      startedAt: now,
      questionStartedAt: now,
      isSubmitting: false,
    });

    return session.sessionId;
  },

  async submitAnswer(questionId, selectedKey) {
    const state = get();
    if (state.status !== 'active' || !state.sessionId || state.isSubmitting) return;
    if (state.answers[questionId]) return;

    const currentUnit = state.units[state.currentUnitIndex];
    const question = currentUnit?.questions.find((q) => q.id === questionId);
    if (!question) return;

    set({ isSubmitting: true });
    try {
      const now = Date.now();
      const elapsedMs =
        state.questionStartedAt !== null ? Math.max(0, now - state.questionStartedAt) : 0;
      const isCorrect = question.answer === selectedKey;

      await studyLogRepository.recordAnswer({
        sessionId: state.sessionId,
        questionId,
        selectedKey,
        isCorrect,
        elapsedMs,
        answeredAt: now,
      });

      set((prev) => ({
        answers: {
          ...prev.answers,
          [questionId]: { selectedKey, isCorrect, elapsedMs },
        },
        questionStartedAt: now,
        isSubmitting: false,
      }));
    } catch (error) {
      set({ isSubmitting: false });
      throw error;
    }
  },

  async nextQuestion() {
    const state = get();
    if (state.status !== 'active' || !state.sessionId || state.isSubmitting) return null;

    const currentUnit = state.units[state.currentUnitIndex];
    const nextQIdx = state.currentQuestionIndex + 1;

    // 1. 同一ユニット内に次の設問がある場合（長文ユニット内の移動）
    if (currentUnit && nextQIdx < currentUnit.questions.length) {
      set({
        currentQuestionIndex: nextQIdx,
        questionStartedAt: Date.now(),
      });
      return null;
    }

    // 2. 次のユニットへ移動
    const nextUIdx = state.currentUnitIndex + 1;
    if (nextUIdx < state.units.length) {
      set({
        currentUnitIndex: nextUIdx,
        currentQuestionIndex: 0,
        questionStartedAt: Date.now(),
      });
      return null;
    }

    // 3. 全問終了 → セッション完了
    set({ isSubmitting: true });
    try {
      const now = Date.now();
      const elapsedMs = state.startedAt !== null ? Math.max(0, now - state.startedAt) : 0;
      const completedSessionId = state.sessionId;
      await studySessionRepository.complete(completedSessionId, {
        elapsedMs,
        completedAt: now,
      });
      set({ status: 'completed', isSubmitting: false });
      return completedSessionId;
    } catch (error) {
      set({ isSubmitting: false });
      throw error;
    }
  },

  async abandonSession() {
    const state = get();
    if (state.status === 'active' && state.sessionId) {
      const elapsedMs = state.startedAt !== null ? Math.max(0, Date.now() - state.startedAt) : 0;
      await studySessionRepository.abandon(state.sessionId, { elapsedMs });
    }
    set({ ...INITIAL_STATE });
  },

  reset() {
    set({ ...INITIAL_STATE });
  },
}));
