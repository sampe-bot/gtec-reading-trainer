import { describe, expect, it } from 'vitest';
import {
  BACKUP_SCHEMA_VERSION,
  formatBackupFilename,
  parseBackupJson,
  type BackupPayload,
} from '@/features/data-sync/backup';

function createValidPayload(): BackupPayload {
  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: '2026-12-05T14:00:00.000Z',
    data: {
      questions: [
        {
          id: 'S01-Q01',
          setNo: 1,
          qNo: 1,
          type: 'single_blank',
          category: 'Vocabulary',
          passageIds: [],
          question: 'Please ____ the report.',
          choices: { A: 'submit', B: 'submitting', C: 'submitted', D: 'submission' },
          answer: 'A',
          translation: '報告書を提出してください。',
          explanation: '動詞の原形が入ります。',
          evidences: [],
        },
      ],
      passages: [
        {
          passageId: 'P001',
          docType: 'email',
          title: 'Notice',
          content: 'Hello team.',
          translation: 'こんにちは。',
        },
      ],
      studyLogs: [
        {
          id: 1,
          sessionId: 'sess-001',
          questionId: 'S01-Q01',
          selectedKey: 'A',
          isCorrect: true,
          elapsedMs: 4200,
          answeredAt: 1796479200000,
        },
      ],
      studySessions: [
        {
          sessionId: 'sess-001',
          mode: 'set',
          status: 'completed',
          setNo: 1,
          totalQuestions: 1,
          correctCount: 1,
          elapsedMs: 4200,
          startedAt: 1796479195800,
          completedAt: 1796479200000,
        },
      ],
      bookmarks: [
        {
          questionId: 'S01-Q01',
          createdAt: 1796479200000,
        },
      ],
    },
  };
}

describe('parseBackupJson', () => {
  it('有効なバックアップJSONを検証して各テーブル件数を返す', () => {
    const payload = createValidPayload();
    const result = parseBackupJson(JSON.stringify(payload));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.counts).toEqual({
      questions: 1,
      passages: 1,
      studyLogs: 1,
      studySessions: 1,
      bookmarks: 1,
    });
    expect(result.payload).toEqual(payload);
  });

  it('構文エラーのJSONを拒否する', () => {
    const result = parseBackupJson('{ broken json');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain('JSON');
  });

  it('未対応の schemaVersion や不正な exportedAt を拒否する', () => {
    const wrongVersion = { ...createValidPayload(), schemaVersion: 99 };
    const r1 = parseBackupJson(JSON.stringify(wrongVersion));
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.error).toContain('schemaVersion');

    const badDate = { ...createValidPayload(), exportedAt: '2026/12/05' };
    const r2 = parseBackupJson(JSON.stringify(badDate));
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.error).toContain('exportedAt');
  });

  it('不正なドメイン値（answerがA〜D以外など）を拒否する', () => {
    const payload = createValidPayload();
    const broken = structuredClone(payload);
    // @ts-expect-error テスト用の不正値
    broken.data.questions[0].answer = 'Z';

    const result = parseBackupJson(JSON.stringify(broken));
    expect(result.ok).toBe(false);
  });

  it('同一テーブル内の主キー重複を拒否する', () => {
    const payload = createValidPayload();
    const firstQuestion = payload.data.questions[0];
    if (!firstQuestion) throw new Error('Expected seed question');
    payload.data.questions.push({ ...firstQuestion });

    const result = parseBackupJson(JSON.stringify(payload));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('重複');
  });
});

describe('formatBackupFilename', () => {
  it('YYYY-MM-DD 形式のバックアップファイル名を生成する', () => {
    const name = formatBackupFilename(new Date(2026, 11, 5)); // 2026-12-05
    expect(name).toBe('gtec-reading-backup-2026-12-05.json');
  });
});
