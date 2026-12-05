import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/database';
import {
  bookmarkRepository,
  isSessionCleared,
  questionRepository,
  studyLogRepository,
  studySessionRepository,
} from '@/db/repositories';
import type { Question } from '@/types/domain';

function makeQuestion(id: string, setNo: number, qNo: number): Question {
  return {
    id,
    setNo,
    qNo,
    type: 'single_blank',
    category: 'Vocabulary',
    passageIds: [],
    question: `Question ${id} ____.`,
    choices: { A: 'optA', B: 'optB', C: 'optC', D: 'optD' },
    answer: 'A',
    translation: '訳文',
    explanation: '解説',
    evidences: [],
  };
}

beforeEach(async () => {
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

describe('studySessionRepository & studyLogRepository', () => {
  it('開始 → 1問ごとの逐次保存 → 完了 の一連のフローを永続化・復元できる', async () => {
    const started = await studySessionRepository.start({
      sessionId: 'sess-001',
      mode: 'set',
      setNo: 1,
      totalQuestions: 2,
      startedAt: 1000,
    });

    expect(started).toEqual({
      sessionId: 'sess-001',
      mode: 'set',
      status: 'in_progress',
      setNo: 1,
      totalQuestions: 2,
      correctCount: 0,
      elapsedMs: 0,
      startedAt: 1000,
    });

    // 1問目：正解（元の選択肢キー 'A' を記録）
    const log1 = await studyLogRepository.recordAnswer({
      sessionId: 'sess-001',
      questionId: 'S01-Q01',
      selectedKey: 'A',
      isCorrect: true,
      elapsedMs: 3000,
      answeredAt: 4000,
    });
    expect(log1.id).toBeTypeOf('number');

    // 1問目保存時点で in_progress セッションの途中経過が更新されている
    const midSession = await studySessionRepository.getById('sess-001');
    expect(midSession?.status).toBe('in_progress');
    expect(midSession?.correctCount).toBe(1);
    expect(midSession?.elapsedMs).toBe(3000);

    // 2問目：不正解
    await studyLogRepository.recordAnswer({
      sessionId: 'sess-001',
      questionId: 'S01-Q02',
      selectedKey: 'C',
      isCorrect: false,
      elapsedMs: 4500,
      answeredAt: 8500,
    });

    // セッション完了
    const completed = await studySessionRepository.complete('sess-001', {
      elapsedMs: 7500,
      completedAt: 9000,
    });

    expect(completed).toEqual({
      sessionId: 'sess-001',
      mode: 'set',
      status: 'completed',
      setNo: 1,
      totalQuestions: 2,
      correctCount: 1,
      elapsedMs: 7500,
      startedAt: 1000,
      completedAt: 9000,
    });

    // /result/:sessionId 相当の復元
    const restoredSession = await studySessionRepository.getById('sess-001');
    const restoredLogs = await studyLogRepository.getBySessionId('sess-001');
    expect(restoredSession).toEqual(completed);
    expect(restoredLogs.map((l) => l.questionId)).toEqual(['S01-Q01', 'S01-Q02']);
    expect(restoredLogs.map((l) => l.selectedKey)).toEqual(['A', 'C']);
  });

  it('abandoned や in_progress のセッションは完了済み集計から除外される', async () => {
    await studySessionRepository.start({
      sessionId: 'sess-completed',
      mode: 'set',
      setNo: 1,
      totalQuestions: 2,
      startedAt: 1000,
    });
    await studyLogRepository.recordAnswer({
      sessionId: 'sess-completed',
      questionId: 'S01-Q01',
      selectedKey: 'A',
      isCorrect: true,
      elapsedMs: 2000,
      answeredAt: 3000,
    });
    await studyLogRepository.recordAnswer({
      sessionId: 'sess-completed',
      questionId: 'S01-Q02',
      selectedKey: 'A',
      isCorrect: true,
      elapsedMs: 2000,
      answeredAt: 5000,
    });
    await studySessionRepository.complete('sess-completed', {
      elapsedMs: 4000,
      completedAt: 5500,
    });

    await studySessionRepository.start({
      sessionId: 'sess-abandoned',
      mode: 'set',
      setNo: 1,
      totalQuestions: 2,
      startedAt: 6000,
    });
    await studyLogRepository.recordAnswer({
      sessionId: 'sess-abandoned',
      questionId: 'S01-Q01',
      selectedKey: 'B',
      isCorrect: false,
      elapsedMs: 1500,
      answeredAt: 7500,
    });
    const abandoned = await studySessionRepository.abandon('sess-abandoned', {
      elapsedMs: 1500,
    });
    expect(abandoned.status).toBe('abandoned');
    expect(abandoned.completedAt).toBeUndefined();

    await studySessionRepository.start({
      sessionId: 'sess-in-progress',
      mode: 'set',
      setNo: 1,
      totalQuestions: 2,
      startedAt: 8000,
    });

    const allCompleted = await studySessionRepository.getAllCompleted();
    const set1Completed = await studySessionRepository.getCompletedBySetNo(1);

    expect(allCompleted.map((s) => s.sessionId)).toEqual(['sess-completed']);
    expect(set1Completed.map((s) => s.sessionId)).toEqual(['sess-completed']);
  });

  it('問題ごとの最新回答ログを取得でき、再インポートでも学習履歴が消えない', async () => {
    await questionRepository.upsertMany([makeQuestion('S01-Q01', 1, 1)]);

    await studySessionRepository.start({
      sessionId: 'sess-1',
      mode: 'set',
      setNo: 1,
      totalQuestions: 1,
      startedAt: 1000,
    });
    await studyLogRepository.recordAnswer({
      sessionId: 'sess-1',
      questionId: 'S01-Q01',
      selectedKey: 'B',
      isCorrect: false,
      elapsedMs: 2000,
      answeredAt: 2000,
    });
    await studyLogRepository.recordAnswer({
      sessionId: 'sess-1',
      questionId: 'S01-Q01',
      selectedKey: 'A',
      isCorrect: true,
      elapsedMs: 1800,
      answeredAt: 5000,
    });

    // 非破壊 Upsert で設問を再インポート
    const summary = await questionRepository.upsertMany([
      makeQuestion('S01-Q01', 1, 1),
      makeQuestion('S01-Q02', 1, 2),
    ]);
    expect(summary).toEqual({ total: 2, inserted: 1, updated: 1 });

    const latestMap = await studyLogRepository.getLatestByQuestionMap();
    expect(latestMap.get('S01-Q01')?.isCorrect).toBe(true);
    expect(latestMap.get('S01-Q01')?.answeredAt).toBe(5000);

    const history = await studyLogRepository.getByQuestionId('S01-Q01');
    expect(history).toHaveLength(2);
  });

  it('クリア判定は completed かつ正答率 95% 以上のみ true を返す', () => {
    expect(isSessionCleared({ status: 'completed', correctCount: 19, totalQuestions: 20 })).toBe(
      true
    );
    expect(isSessionCleared({ status: 'completed', correctCount: 18, totalQuestions: 20 })).toBe(
      false
    );
    expect(isSessionCleared({ status: 'abandoned', correctCount: 20, totalQuestions: 20 })).toBe(
      false
    );
    expect(isSessionCleared({ status: 'in_progress', correctCount: 20, totalQuestions: 20 })).toBe(
      false
    );
    expect(isSessionCleared({ status: 'completed', correctCount: 0, totalQuestions: 0 })).toBe(
      false
    );
  });
});

describe('bookmarkRepository', () => {
  it('ブックマークのトグル・一覧取得（新しい順）・ID集合取得ができる', async () => {
    expect(await bookmarkRepository.isBookmarked('S01-Q01')).toBe(false);

    expect(await bookmarkRepository.toggle('S01-Q01', 1000)).toBe(true);
    expect(await bookmarkRepository.toggle('S01-Q02', 2000)).toBe(true);
    expect(await bookmarkRepository.isBookmarked('S01-Q01')).toBe(true);

    const list = await bookmarkRepository.getAll();
    expect(list.map((b) => b.questionId)).toEqual(['S01-Q02', 'S01-Q01']);

    const ids = await bookmarkRepository.getAllIds();
    expect(ids).toEqual(new Set(['S01-Q01', 'S01-Q02']));

    // 再度トグルすると解除される
    expect(await bookmarkRepository.toggle('S01-Q01')).toBe(false);
    expect(await bookmarkRepository.isBookmarked('S01-Q01')).toBe(false);
    expect(await bookmarkRepository.getAllIds()).toEqual(new Set(['S01-Q02']));
  });
});
