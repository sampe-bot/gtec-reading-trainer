import Dexie from 'dexie';
import { db } from '@/db/database';
import {
  CLEAR_ACCURACY_THRESHOLD,
  type Bookmark,
  type Passage,
  type Question,
  type StudyLog,
  type StudySession,
  type StudySessionMode,
} from '@/types/domain';

export interface UpsertSummary {
  total: number;
  inserted: number;
  updated: number;
}

export interface StartSessionInput {
  mode: StudySessionMode;
  totalQuestions: number;
  setNo?: number;
  category?: string;
  sessionId?: string;
  startedAt?: number;
}

export interface RecordAnswerInput {
  sessionId: string;
  questionId: string;
  selectedKey: StudyLog['selectedKey'];
  isCorrect: boolean;
  elapsedMs: number;
  answeredAt?: number;
}

const EMPTY_SUMMARY: UpsertSummary = { total: 0, inserted: 0, updated: 0 };

function summarize(total: number, existing: readonly unknown[]): UpsertSummary {
  const updated = existing.filter((x) => x !== undefined).length;
  return { total, inserted: total - updated, updated };
}

/** セッションが「完了かつ正答率 95% 以上」のクリア条件を満たしているか判定する */
export function isSessionCleared(
  session: Pick<StudySession, 'status' | 'correctCount' | 'totalQuestions'>
): boolean {
  if (session.status !== 'completed' || session.totalQuestions <= 0) {
    return false;
  }
  return session.correctCount / session.totalQuestions >= CLEAR_ACCURACY_THRESHOLD;
}

/*
 * 非破壊 Upsert の方針:
 * - questions / passages は主キーで bulkPut（同じIDは上書き、新しいIDは追加）
 * - studyLogs / studySessions / bookmarks には触れないので、再インポートしても学習履歴は残る
 * - CSV から消えたIDは削除しない（過去ログの参照切れを防ぐ）
 */
export const questionRepository = {
  async upsertMany(questions: Question[]): Promise<UpsertSummary> {
    if (questions.length === 0) return EMPTY_SUMMARY;
    return db.transaction('rw', db.questions, async () => {
      const existing = await db.questions.bulkGet(questions.map((q) => q.id));
      await db.questions.bulkPut(questions);
      return summarize(questions.length, existing);
    });
  },

  /** questions が参照しているのに passages テーブルにない passageId を返す */
  async findMissingPassageIds(questions: Question[]): Promise<string[]> {
    const referenced = [...new Set(questions.flatMap((q) => q.passageIds))];
    if (referenced.length === 0) return [];
    const found = await db.passages.bulkGet(referenced);
    return referenced.filter((_, i) => found[i] === undefined);
  },

  getAll(): Promise<Question[]> {
    return db.questions.orderBy('[setNo+qNo]').toArray();
  },

  /** 指定した順序のまま取得（存在しないIDは除外） */
  async getByIds(questionIds: string[]): Promise<Question[]> {
    if (questionIds.length === 0) return [];
    const found = await db.questions.bulkGet(questionIds);
    return found.filter((q): q is Question => q !== undefined);
  },

  getBySetNo(setNo: number): Promise<Question[]> {
    return db.questions
      .where('[setNo+qNo]')
      .between([setNo, Dexie.minKey], [setNo, Dexie.maxKey])
      .toArray();
  },

  /** 指定パッセージを参照する設問（*passageIds の MultiEntry インデックスを使う） */
  getByPassageId(passageId: string): Promise<Question[]> {
    return db.questions.where('passageIds').equals(passageId).toArray();
  },
};

export const passageRepository = {
  async upsertMany(passages: Passage[]): Promise<UpsertSummary> {
    if (passages.length === 0) return EMPTY_SUMMARY;
    return db.transaction('rw', db.passages, async () => {
      const existing = await db.passages.bulkGet(passages.map((p) => p.passageId));
      await db.passages.bulkPut(passages);
      return summarize(passages.length, existing);
    });
  },

  getAll(): Promise<Passage[]> {
    return db.passages.toArray();
  },

  /** 指定した順序のまま取得（存在しないIDは除外） */
  async getByIds(passageIds: string[]): Promise<Passage[]> {
    if (passageIds.length === 0) return [];
    const found = await db.passages.bulkGet(passageIds);
    return found.filter((p): p is Passage => p !== undefined);
  },
};

export const studySessionRepository = {
  async start(input: StartSessionInput): Promise<StudySession> {
    const session: StudySession = {
      sessionId: input.sessionId ?? crypto.randomUUID(),
      mode: input.mode,
      status: 'in_progress',
      ...(input.setNo !== undefined ? { setNo: input.setNo } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      totalQuestions: input.totalQuestions,
      correctCount: 0,
      elapsedMs: 0,
      startedAt: input.startedAt ?? Date.now(),
    };
    await db.studySessions.add(session);
    return session;
  },

  async complete(
    sessionId: string,
    options: { elapsedMs: number; completedAt?: number }
  ): Promise<StudySession> {
    return db.transaction('rw', [db.studySessions, db.studyLogs], async () => {
      const existing = await db.studySessions.get(sessionId);
      if (!existing) {
        throw new Error(`StudySession "${sessionId}" not found.`);
      }
      const logs = await db.studyLogs.where('sessionId').equals(sessionId).toArray();
      const correctCount = logs.filter((log) => log.isCorrect).length;
      const updated: StudySession = {
        ...existing,
        status: 'completed',
        correctCount,
        elapsedMs: options.elapsedMs,
        completedAt: options.completedAt ?? Date.now(),
      };
      await db.studySessions.put(updated);
      return updated;
    });
  },

  async abandon(sessionId: string, options: { elapsedMs: number }): Promise<StudySession> {
    return db.transaction('rw', [db.studySessions, db.studyLogs], async () => {
      const existing = await db.studySessions.get(sessionId);
      if (!existing) {
        throw new Error(`StudySession "${sessionId}" not found.`);
      }
      const logs = await db.studyLogs.where('sessionId').equals(sessionId).toArray();
      const correctCount = logs.filter((log) => log.isCorrect).length;
      const updated: StudySession = {
        ...existing,
        status: 'abandoned',
        correctCount,
        elapsedMs: options.elapsedMs,
      };
      delete updated.completedAt;
      await db.studySessions.put(updated);
      return updated;
    });
  },

  getById(sessionId: string): Promise<StudySession | undefined> {
    return db.studySessions.get(sessionId);
  },

  /** 集計対象となる完了済みセッションのみを新しい順で返す（abandoned / in_progress は除外） */
  async getAllCompleted(): Promise<StudySession[]> {
    const completed = await db.studySessions.where('status').equals('completed').toArray();
    return completed.sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
  },

  async getCompletedBySetNo(setNo: number): Promise<StudySession[]> {
    const sessions = await db.studySessions.where('setNo').equals(setNo).toArray();
    return sessions
      .filter((s) => s.mode === 'set' && s.status === 'completed')
      .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
  },
};

export const studyLogRepository = {
  /**
   * 1問解答するたびに逐次保存する。
   * 紐づくセッションが in_progress であれば、途中経過（correctCount / elapsedMs）も同期更新する。
   */
  async recordAnswer(input: RecordAnswerInput): Promise<StudyLog> {
    return db.transaction('rw', [db.studyLogs, db.studySessions], async () => {
      const log: StudyLog = {
        sessionId: input.sessionId,
        questionId: input.questionId,
        selectedKey: input.selectedKey,
        isCorrect: input.isCorrect,
        elapsedMs: input.elapsedMs,
        answeredAt: input.answeredAt ?? Date.now(),
      };
      const id = await db.studyLogs.add(log);

      const session = await db.studySessions.get(input.sessionId);
      if (session && session.status === 'in_progress') {
        await db.studySessions.put({
          ...session,
          correctCount: session.correctCount + (log.isCorrect ? 1 : 0),
          elapsedMs: session.elapsedMs + log.elapsedMs,
        });
      }

      return { ...log, id };
    });
  },

  getBySessionId(sessionId: string): Promise<StudyLog[]> {
    return db.studyLogs.where('sessionId').equals(sessionId).sortBy('answeredAt');
  },

  getByQuestionId(questionId: string): Promise<StudyLog[]> {
    return db.studyLogs
      .where('[questionId+answeredAt]')
      .between([questionId, Dexie.minKey], [questionId, Dexie.maxKey])
      .toArray();
  },

  /** 各問題IDに対する最新の回答ログを返す */
  async getLatestByQuestionMap(): Promise<Map<string, StudyLog>> {
    const logs = await db.studyLogs.orderBy('answeredAt').toArray();
    const latest = new Map<string, StudyLog>();
    for (const log of logs) {
      latest.set(log.questionId, log);
    }
    return latest;
  },
};

export const bookmarkRepository = {
  async toggle(questionId: string, createdAt: number = Date.now()): Promise<boolean> {
    return db.transaction('rw', db.bookmarks, async () => {
      const existing = await db.bookmarks.get(questionId);
      if (existing) {
        await db.bookmarks.delete(questionId);
        return false;
      }
      await db.bookmarks.put({ questionId, createdAt });
      return true;
    });
  },

  async add(questionId: string, createdAt: number = Date.now()): Promise<void> {
    await db.bookmarks.put({ questionId, createdAt });
  },

  async remove(questionId: string): Promise<void> {
    await db.bookmarks.delete(questionId);
  },

  async isBookmarked(questionId: string): Promise<boolean> {
    const item = await db.bookmarks.get(questionId);
    return item !== undefined;
  },

  getAll(): Promise<Bookmark[]> {
    return db.bookmarks.orderBy('createdAt').reverse().toArray();
  },

  async getAllIds(): Promise<Set<string>> {
    const keys = await db.bookmarks.toCollection().primaryKeys();
    return new Set(keys);
  },
};
