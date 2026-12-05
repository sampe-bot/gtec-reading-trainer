import Dexie from 'dexie';
import { db } from './database';
import type { Passage, Question } from '../types/domain';

export interface UpsertSummary {
  total: number;
  inserted: number;
  updated: number;
}

const EMPTY_SUMMARY: UpsertSummary = { total: 0, inserted: 0, updated: 0 };

function summarize(total: number, existing: readonly unknown[]): UpsertSummary {
  const updated = existing.filter((x) => x !== undefined).length;
  return { total, inserted: total - updated, updated };
}

/*
 * 非破壊 Upsert の方針:
 * - questions / passages は主キーで bulkPut（同じIDは上書き、新しいIDは追加）
 * - studyLogs / bookmarks には触れないので、再インポートしても学習履歴は残る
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