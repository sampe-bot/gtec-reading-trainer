import { isSessionCleared } from '@/db/repositories';
import { formatAccuracy } from '@/lib/format';
import type { Question, StudyLog, StudySession } from '@/types/domain';

export interface SetCardSummary {
  setNo: number;
  questionCount: number;
  attempts: number;
  bestAccuracy: number | null;
  clearCount: number;
  isCleared: boolean;
}

export interface CategorySummary {
  name: string;
  questionCount: number;
  wrongCount: number;
}

export interface DashboardStats {
  totalQuestions: number;
  masteredCount: number;
  masteryRate: number;
  wrongCount: number;
  bookmarkCount: number;
  completedSessionCount: number;
  clearedSetCount: number;
  sets: SetCardSummary[];
  categories: CategorySummary[];
}

export function computeDashboardStats(input: {
  questions: readonly Question[];
  sessions: readonly StudySession[];
  latestLogByQuestion: ReadonlyMap<string, StudyLog>;
  bookmarkIds: ReadonlySet<string>;
}): DashboardStats {
  const { questions, sessions, latestLogByQuestion, bookmarkIds } = input;

  let masteredCount = 0;
  let wrongCount = 0;
  let bookmarkCount = 0;

  const setQuestionCounts = new Map<number, number>();
  const categoryStats = new Map<string, { questionCount: number; wrongCount: number }>();

  for (const q of questions) {
    const latest = latestLogByQuestion.get(q.id);
    const isMastered = latest?.isCorrect === true;
    const isWrong = latest?.isCorrect === false;

    if (isMastered) masteredCount++;
    if (isWrong) wrongCount++;
    if (bookmarkIds.has(q.id)) bookmarkCount++;

    setQuestionCounts.set(q.setNo, (setQuestionCounts.get(q.setNo) ?? 0) + 1);

    const cat = categoryStats.get(q.category) ?? { questionCount: 0, wrongCount: 0 };
    cat.questionCount++;
    if (isWrong) cat.wrongCount++;
    categoryStats.set(q.category, cat);
  }

  const completedSessions = sessions.filter((s) => s.status === 'completed');

  const setSessionMap = new Map<number, StudySession[]>();
  for (const s of completedSessions) {
    if (s.mode === 'set' && s.setNo !== undefined) {
      const list = setSessionMap.get(s.setNo) ?? [];
      list.push(s);
      setSessionMap.set(s.setNo, list);
    }
  }

  const sets: SetCardSummary[] = [...setQuestionCounts.entries()]
    .sort(([a], [b]) => a - b)
    .map(([setNo, questionCount]) => {
      const setSessions = setSessionMap.get(setNo) ?? [];
      let bestAccuracy: number | null = null;
      let clearCount = 0;

      for (const s of setSessions) {
        const acc = formatAccuracy(s.correctCount, s.totalQuestions);
        if (bestAccuracy === null || acc > bestAccuracy) {
          bestAccuracy = acc;
        }
        if (isSessionCleared(s)) {
          clearCount++;
        }
      }

      return {
        setNo,
        questionCount,
        attempts: setSessions.length,
        bestAccuracy,
        clearCount,
        isCleared: clearCount > 0,
      };
    });

  const categories: CategorySummary[] = [...categoryStats.entries()]
    .map(([name, stat]) => ({ name, ...stat }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    totalQuestions: questions.length,
    masteredCount,
    masteryRate: formatAccuracy(masteredCount, questions.length),
    wrongCount,
    bookmarkCount,
    completedSessionCount: completedSessions.length,
    clearedSetCount: sets.filter((s) => s.isCleared).length,
    sets,
    categories,
  };
}
