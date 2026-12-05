import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/database';
import { studyLogRepository, studySessionRepository } from '@/db/repositories';
import { createSeededRng } from '@/lib/shuffle';
import { getOverallQuestionIndex, useQuizStore } from '@/stores/useQuizStore';
import type { Passage, Question } from '@/types/domain';

function makeQuestion(overrides: Partial<Question> = {}): Question {
  return {
    id: 'S01-Q01',
    setNo: 1,
    qNo: 1,
    type: 'single_blank',
    category: 'Vocabulary',
    passageIds: [],
    question: 'Question ____.',
    choices: { A: 'alpha', B: 'beta', C: 'gamma', D: 'delta' },
    answer: 'A',
    translation: '訳文',
    explanation: '解説',
    evidences: [],
    ...overrides,
  };
}

function makePassage(passageId: string): Passage {
  return {
    passageId,
    docType: 'email',
    title: `Title ${passageId}`,
    content: `Content ${passageId}`,
    translation: `訳 ${passageId}`,
  };
}

beforeEach(async () => {
  useQuizStore.getState().reset();
  await db.transaction(
    'rw',
    [db.questions, db.passages, db.studyLogs, db.studySessions, db.bookmarks],
    async () => {
      await Promise.all([
        db.questions.clear(),
        db.passages.clear(),
        db.studyLogs.clear(),
        db.studySessions.clear(),
        db.bookmarks.clear(),
      ]);
    }
  );
});

describe('useQuizStore', () => {
  it('選択肢シャッフルをセッション開始時に固定し、元のChoiceKeyで逐次保存して完了できる', async () => {
    const q1 = makeQuestion({ id: 'S01-Q01', qNo: 1, answer: 'B' });
    const q2 = makeQuestion({ id: 'S01-Q02', qNo: 2, answer: 'D' });

    const sessionId = await useQuizStore.getState().startSession({
      mode: 'set',
      title: 'Set 1',
      setNo: 1,
      questions: [q1, q2],
      shuffleChoices: true,
      rng: createSeededRng(42),
    });

    const initialOrder = useQuizStore.getState().choiceOrders['S01-Q01'];
    expect(initialOrder).toHaveLength(4);

    // 1問目に元のキー 'B' で解答（正解）
    await useQuizStore.getState().submitAnswer('S01-Q01', 'B');

    // 解答後も選択肢の並び順が変わらないこと
    expect(useQuizStore.getState().choiceOrders['S01-Q01']).toEqual(initialOrder);
    expect(useQuizStore.getState().answers['S01-Q01']?.isCorrect).toBe(true);

    // 1問解答した時点で DB に逐次保存されていること
    const midLogs = await studyLogRepository.getBySessionId(sessionId);
    expect(midLogs).toHaveLength(1);
    expect(midLogs[0]?.selectedKey).toBe('B');
    expect(midLogs[0]?.isCorrect).toBe(true);

    // 次の問題へ移動（まだ完了しないので null）
    const nextRes = await useQuizStore.getState().nextQuestion();
    expect(nextRes).toBeNull();
    expect(useQuizStore.getState().currentUnitIndex).toBe(1);

    // 2問目に元のキー 'A' で解答（不正解）
    await useQuizStore.getState().submitAnswer('S01-Q02', 'A');
    expect(useQuizStore.getState().answers['S01-Q02']?.isCorrect).toBe(false);

    // 最後の問題で nextQuestion() を呼ぶとセッション完了し sessionId が返る
    const completedId = await useQuizStore.getState().nextQuestion();
    expect(completedId).toBe(sessionId);
    expect(useQuizStore.getState().status).toBe('completed');

    const savedSession = await studySessionRepository.getById(sessionId);
    expect(savedSession?.status).toBe('completed');
    expect(savedSession?.correctCount).toBe(1);
    expect(savedSession?.totalQuestions).toBe(2);
  });

  it('複数設問を持つ長文ユニット内を順番に進み、ユニット跨ぎで完了できる', async () => {
    const q1 = makeQuestion({
      id: 'S01-Q04',
      qNo: 4,
      type: 'single_passage',
      passageIds: ['P001'],
      answer: 'B',
    });
    const q2 = makeQuestion({
      id: 'S01-Q05',
      qNo: 5,
      type: 'single_passage',
      passageIds: ['P001'],
      answer: 'C',
    });
    const q3 = makeQuestion({
      id: 'S01-Q06',
      qNo: 6,
      type: 'single_blank',
      passageIds: [],
      answer: 'A',
    });

    const sessionId = await useQuizStore.getState().startSession({
      mode: 'set',
      title: 'Set 1',
      setNo: 1,
      questions: [q1, q2, q3],
      passages: [makePassage('P001')],
      shuffleChoices: false,
    });

    // P001ユニット（2問）＋短文ユニット（1問）＝2ユニット、全3問
    expect(useQuizStore.getState().units).toHaveLength(2);
    expect(useQuizStore.getState().totalQuestions).toBe(3);

    // Unit 0 - Q0 (S01-Q04)
    await useQuizStore.getState().submitAnswer('S01-Q04', 'B');
    expect(await useQuizStore.getState().nextQuestion()).toBeNull();
    expect(useQuizStore.getState().currentUnitIndex).toBe(0);
    expect(useQuizStore.getState().currentQuestionIndex).toBe(1);
    expect(
      getOverallQuestionIndex(
        useQuizStore.getState().units,
        useQuizStore.getState().currentUnitIndex,
        useQuizStore.getState().currentQuestionIndex
      )
    ).toBe(1);

    // Unit 0 - Q1 (S01-Q05)
    await useQuizStore.getState().submitAnswer('S01-Q05', 'C');
    expect(await useQuizStore.getState().nextQuestion()).toBeNull();
    expect(useQuizStore.getState().currentUnitIndex).toBe(1);
    expect(useQuizStore.getState().currentQuestionIndex).toBe(0);

    // Unit 1 - Q0 (S01-Q06)
    await useQuizStore.getState().submitAnswer('S01-Q06', 'A');
    expect(await useQuizStore.getState().nextQuestion()).toBe(sessionId);

    const saved = await studySessionRepository.getById(sessionId);
    expect(saved?.correctCount).toBe(3);
    expect(saved?.totalQuestions).toBe(3);
  });

  it('途中終了（abandonSession）で abandoned として保存され、ストアがリセットされる', async () => {
    const q1 = makeQuestion({ id: 'S01-Q01', qNo: 1, answer: 'A' });
    const q2 = makeQuestion({ id: 'S01-Q02', qNo: 2, answer: 'C' });

    const sessionId = await useQuizStore.getState().startSession({
      mode: 'set',
      title: 'Set 1',
      setNo: 1,
      questions: [q1, q2],
      shuffleChoices: false,
    });

    await useQuizStore.getState().submitAnswer('S01-Q01', 'A');
    await useQuizStore.getState().abandonSession();

    expect(useQuizStore.getState().status).toBe('idle');
    expect(useQuizStore.getState().sessionId).toBeNull();

    const saved = await studySessionRepository.getById(sessionId);
    expect(saved?.status).toBe('abandoned');
    expect(await studySessionRepository.getAllCompleted()).toEqual([]);
  });
});
