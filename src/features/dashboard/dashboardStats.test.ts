import { describe, expect, it } from 'vitest';
import { computeDashboardStats } from '@/features/dashboard/dashboardStats';
import type { Question, StudyLog, StudySession } from '@/types/domain';

function makeQuestion(id: string, setNo: number, category: string): Question {
  return {
    id,
    setNo,
    qNo: 1,
    type: 'single_blank',
    category,
    passageIds: [],
    question: `Question ${id}`,
    choices: { A: 'a', B: 'b', C: 'c', D: 'd' },
    answer: 'A',
    translation: '',
    explanation: '',
    evidences: [],
  };
}

describe('computeDashboardStats', () => {
  it('全体習得率・セット別最高スコア・95%クリア回数・カテゴリ別集計を正しく計算し、abandonedを除外する', () => {
    const questions = [
      makeQuestion('S01-Q01', 1, 'Vocabulary'),
      makeQuestion('S01-Q02', 1, 'Vocabulary'),
      makeQuestion('S02-Q01', 2, 'Grammar'),
    ];

    const latestLogByQuestion = new Map<string, StudyLog>([
      [
        'S01-Q01',
        {
          id: 1,
          sessionId: 's1',
          questionId: 'S01-Q01',
          selectedKey: 'A',
          isCorrect: true,
          elapsedMs: 1000,
          answeredAt: 1000,
        },
      ],
      [
        'S01-Q02',
        {
          id: 2,
          sessionId: 's1',
          questionId: 'S01-Q02',
          selectedKey: 'B',
          isCorrect: false,
          elapsedMs: 1000,
          answeredAt: 2000,
        },
      ],
    ]);

    const sessions: StudySession[] = [
      // Set 1: 90%（未クリア）
      {
        sessionId: 's1',
        mode: 'set',
        status: 'completed',
        setNo: 1,
        totalQuestions: 20,
        correctCount: 18,
        elapsedMs: 10000,
        startedAt: 1000,
        completedAt: 11000,
      },
      // Set 1: 95%（クリア）
      {
        sessionId: 's2',
        mode: 'set',
        status: 'completed',
        setNo: 1,
        totalQuestions: 20,
        correctCount: 19,
        elapsedMs: 9000,
        startedAt: 20000,
        completedAt: 29000,
      },
      // Set 2: abandoned 100%（集計対象外）
      {
        sessionId: 's3',
        mode: 'set',
        status: 'abandoned',
        setNo: 2,
        totalQuestions: 1,
        correctCount: 1,
        elapsedMs: 1000,
        startedAt: 30000,
      },
    ];

    const stats = computeDashboardStats({
      questions,
      sessions,
      latestLogByQuestion,
      bookmarkIds: new Set(['S01-Q02', 'DELETED-ID']),
    });

    expect(stats.totalQuestions).toBe(3);
    expect(stats.masteredCount).toBe(1);
    expect(stats.masteryRate).toBe(33);
    expect(stats.wrongCount).toBe(1);
    expect(stats.bookmarkCount).toBe(1);
    expect(stats.completedSessionCount).toBe(2);
    expect(stats.clearedSetCount).toBe(1);

    expect(stats.sets).toEqual([
      {
        setNo: 1,
        questionCount: 2,
        attempts: 2,
        bestAccuracy: 95,
        clearCount: 1,
        isCleared: true,
      },
      {
        setNo: 2,
        questionCount: 1,
        attempts: 0,
        bestAccuracy: null,
        clearCount: 0,
        isCleared: false,
      },
    ]);

    expect(stats.categories).toEqual([
      { name: 'Grammar', questionCount: 1, wrongCount: 0 },
      { name: 'Vocabulary', questionCount: 2, wrongCount: 1 },
    ]);
  });

  it('データ0件でも NaN にならず安全に0を返す', () => {
    const stats = computeDashboardStats({
      questions: [],
      sessions: [],
      latestLogByQuestion: new Map(),
      bookmarkIds: new Set(),
    });

    expect(stats.masteryRate).toBe(0);
    expect(stats.sets).toEqual([]);
    expect(stats.categories).toEqual([]);
  });
});
