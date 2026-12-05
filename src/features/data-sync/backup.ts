import { z } from 'zod';
import { db } from '@/db/database';
import {
  CHOICE_KEYS,
  DOC_TYPES,
  QUESTION_TYPES,
  STUDY_SESSION_MODES,
  STUDY_SESSION_STATUSES,
  type Bookmark,
  type Passage,
  type Question,
  type StudyLog,
  type StudySession,
} from '@/types/domain';

export const BACKUP_SCHEMA_VERSION = 1 as const;

const evidenceRefSchema = z.object({
  passageId: z.string().min(1).optional(),
  quote: z.string().min(1),
});

const questionSchema: z.ZodType<Question> = z.object({
  id: z.string().min(1),
  setNo: z.number().int().positive(),
  qNo: z.number().int().positive(),
  type: z.enum(QUESTION_TYPES),
  category: z.string().min(1),
  passageIds: z.array(z.string().min(1)),
  question: z.string().min(1),
  choices: z.object({
    A: z.string().min(1),
    B: z.string().min(1),
    C: z.string().min(1),
    D: z.string().min(1),
  }),
  answer: z.enum(CHOICE_KEYS),
  translation: z.string(),
  explanation: z.string(),
  evidences: z.array(evidenceRefSchema),
});

const passageSchema: z.ZodType<Passage> = z.object({
  passageId: z.string().min(1),
  docType: z.enum(DOC_TYPES),
  title: z.string(),
  content: z.string().min(1),
  translation: z.string(),
});

const studyLogSchema: z.ZodType<StudyLog> = z.object({
  id: z.number().int().positive().optional(),
  sessionId: z.string().min(1),
  questionId: z.string().min(1),
  selectedKey: z.enum(CHOICE_KEYS),
  isCorrect: z.boolean(),
  elapsedMs: z.number().nonnegative(),
  answeredAt: z.number().int().nonnegative(),
});

const studySessionSchema: z.ZodType<StudySession> = z.object({
  sessionId: z.string().min(1),
  mode: z.enum(STUDY_SESSION_MODES),
  status: z.enum(STUDY_SESSION_STATUSES),
  setNo: z.number().int().positive().optional(),
  category: z.string().min(1).optional(),
  totalQuestions: z.number().int().nonnegative(),
  correctCount: z.number().int().nonnegative(),
  elapsedMs: z.number().nonnegative(),
  startedAt: z.number().int().nonnegative(),
  completedAt: z.number().int().nonnegative().optional(),
});

const bookmarkSchema: z.ZodType<Bookmark> = z.object({
  questionId: z.string().min(1),
  createdAt: z.number().int().nonnegative(),
});

export const backupPayloadSchema = z
  .object({
    schemaVersion: z.literal(BACKUP_SCHEMA_VERSION, {
      error: `未対応のバックアップ形式です（schemaVersion: ${BACKUP_SCHEMA_VERSION} が必要です）`,
    }),
    exportedAt: z.iso.datetime({ error: 'exportedAt の日時形式が不正です' }),
    data: z.object({
      questions: z.array(questionSchema),
      passages: z.array(passageSchema),
      studyLogs: z.array(studyLogSchema),
      studySessions: z.array(studySessionSchema),
      bookmarks: z.array(bookmarkSchema),
    }),
  })
  .superRefine((payload, ctx) => {
    const checkUnique = <T,>(
      items: readonly T[],
      getKey: (item: T) => string,
      path: string,
      label: string
    ) => {
      const seen = new Set<string>();
      for (const item of items) {
        const key = getKey(item);
        if (seen.has(key)) {
          ctx.addIssue({
            code: 'custom',
            path: ['data', path],
            message: `${label} "${key}" が重複しています`,
          });
          return;
        }
        seen.add(key);
      }
    };

    checkUnique(payload.data.questions, (q) => q.id, 'questions', 'question id');
    checkUnique(payload.data.passages, (p) => p.passageId, 'passages', 'passageId');
    checkUnique(payload.data.studySessions, (s) => s.sessionId, 'studySessions', 'sessionId');
    checkUnique(payload.data.bookmarks, (b) => b.questionId, 'bookmarks', 'bookmark questionId');
  });

export type BackupPayload = z.infer<typeof backupPayloadSchema>;

export interface BackupCounts {
  questions: number;
  passages: number;
  studyLogs: number;
  studySessions: number;
  bookmarks: number;
}

export type BackupParseResult =
  | { ok: true; payload: BackupPayload; counts: BackupCounts }
  | { ok: false; error: string };

export function parseBackupJson(jsonText: string): BackupParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: 'JSON の構文エラーのため読み込めませんでした。ファイルを確認してください。' };
  }

  const parsed = backupPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .slice(0, 5)
      .map((issue) => {
        const path = issue.path.map(String).join('.');
        return path ? `${path}: ${issue.message}` : issue.message;
      })
      .join(' / ');
    return {
      ok: false,
      error: `バックアップデータの検証に失敗しました: ${details}`,
    };
  }

  const { data } = parsed.data;
  return {
    ok: true,
    payload: parsed.data,
    counts: {
      questions: data.questions.length,
      passages: data.passages.length,
      studyLogs: data.studyLogs.length,
      studySessions: data.studySessions.length,
      bookmarks: data.bookmarks.length,
    },
  };
}

export async function createBackupPayload(): Promise<BackupPayload> {
  const [questions, passages, studyLogs, studySessions, bookmarks] = await db.transaction(
    'r',
    [db.questions, db.passages, db.studyLogs, db.studySessions, db.bookmarks],
    () =>
      Promise.all([
        db.questions.toArray(),
        db.passages.toArray(),
        db.studyLogs.toArray(),
        db.studySessions.toArray(),
        db.bookmarks.toArray(),
      ])
  );

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      questions,
      passages,
      studyLogs,
      studySessions,
      bookmarks,
    },
  };
}

export async function restoreBackupPayload(payload: BackupPayload): Promise<BackupCounts> {
  const { questions, passages, studyLogs, studySessions, bookmarks } = payload.data;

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

      await Promise.all([
        questions.length > 0 ? db.questions.bulkAdd(questions) : Promise.resolve(),
        passages.length > 0 ? db.passages.bulkAdd(passages) : Promise.resolve(),
        studyLogs.length > 0 ? db.studyLogs.bulkAdd(studyLogs) : Promise.resolve(),
        studySessions.length > 0 ? db.studySessions.bulkAdd(studySessions) : Promise.resolve(),
        bookmarks.length > 0 ? db.bookmarks.bulkAdd(bookmarks) : Promise.resolve(),
      ]);
    }
  );

  return {
    questions: questions.length,
    passages: passages.length,
    studyLogs: studyLogs.length,
    studySessions: studySessions.length,
    bookmarks: bookmarks.length,
  };
}

export function formatBackupFilename(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `gtec-reading-backup-${yyyy}-${mm}-${dd}.json`;
}
