import { z } from 'zod';
import {
  CHOICE_KEYS,
  DOC_TYPES,
  QUESTION_TYPES,
  type EvidenceRef,
  type Passage,
  type Question,
} from '../types/domain';

// 必須ヘッダー（csvParser.ts のヘッダー検証と共有）
export const REQUIRED_QUESTION_HEADERS = [
  'id', 'set_no', 'q_no', 'type', 'category', 'question',
  'choice_a', 'choice_b', 'choice_c', 'choice_d', 'answer',
] as const;

export const REQUIRED_PASSAGE_HEADERS = ['passage_id', 'doc_type', 'content'] as const;

// ---- フィールド部品（エラーメッセージは日本語に統一） ----
const requiredString = (name: string) =>
  z.string({ error: `${name}は必須です` }).trim().min(1, `${name}は必須です`);

const optionalString = () => z.string().trim().optional().default('');

const positiveIntField = (name: string) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    z.coerce
      .number({ error: `${name}は1以上の整数を入力してください` })
      .int(`${name}は整数で入力してください`)
      .positive(`${name}は1以上の整数を入力してください`)
  );

const enumField = <const T extends readonly [string, ...string[]]>(
  name: string,
  values: T,
  normalize: (s: string) => string
) => {
  const message = `${name}は ${values.join(' / ')} のいずれかを指定してください`;
  return z
    .string({ error: message })
    .trim()
    .transform(normalize)
    .pipe(z.enum(values, { error: message }));
};

const questionTypeSchema = enumField('type', QUESTION_TYPES, (s) => s.toLowerCase());
const docTypeSchema = enumField('doc_type', DOC_TYPES, (s) => s.toLowerCase());
const choiceKeySchema = enumField('answer', CHOICE_KEYS, (s) => s.toUpperCase());

// ---- 複合値のパース ----
/** "P001,P002" / "P001、P002" / "P001;P002" / 空白・改行区切りを許容 */
export function parsePassageIds(raw: string): string[] {
  return raw.split(/[,、;\s]+/).map((s) => s.trim()).filter(Boolean);
}

/** "引用文" または "P001::引用文" を "||" 区切りで複数指定 */
export function parseEvidences(raw: string): EvidenceRef[] {
  return raw
    .split('||')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((item): EvidenceRef => {
      const m = item.match(/^([A-Za-z0-9_-]+)::([\s\S]+)$/);
      if (m?.[1] !== undefined && m[2] !== undefined) {
        return { passageId: m[1], quote: m[2].trim() };
      }
      return { quote: item };
    });
}

/**
 * 指定した列に単体エラーがない場合だけ相関チェックを実行する。
 * Zod v4 の既定では、どこかの列にエラーがあると refine 全体がスキップされるため。
 */
const whenNoIssuesOn =
  (...keys: string[]) =>
  (payload: z.core.ParsePayload): boolean =>
    !payload.issues.some((issue) => keys.includes(String(issue.path?.[0] ?? '')));

// ---- questions.csv ----
const questionCsvBaseSchema = z.object({
  id: requiredString('id'),
  set_no: positiveIntField('set_no'),
  q_no: positiveIntField('q_no'),
  type: questionTypeSchema,
  category: requiredString('category'),
  passage_ids: optionalString(),
  question: requiredString('question'),
  choice_a: requiredString('choice_a'),
  choice_b: requiredString('choice_b'),
  choice_c: requiredString('choice_c'),
  choice_d: requiredString('choice_d'),
  answer: choiceKeySchema,
  translation: optionalString(),
  explanation: optionalString(),
  evidence: optionalString(),
});

type QuestionCsvBase = z.output<typeof questionCsvBaseSchema>;

function validatePassageRefs(row: QuestionCsvBase, ctx: z.RefinementCtx<QuestionCsvBase>): void {
  const ids = parsePassageIds(row.passage_ids);
  const addIssue = (path: keyof QuestionCsvBase, message: string) =>
    ctx.addIssue({ code: 'custom', path: [path], message });

  if (row.type === 'single_blank' && ids.length > 0) {
    addIssue('passage_ids', 'single_blank では passage_ids を空にしてください');
  }
  if (row.type !== 'single_blank' && ids.length === 0) {
    addIssue('passage_ids', `${row.type} では passage_ids が1件以上必要です`);
  }
  if (row.type === 'single_passage' && ids.length > 1) {
    addIssue('passage_ids', 'single_passage では passage_ids は1件のみ指定してください');
  }
  if (row.type === 'multi_passage' && ids.length < 2) {
    addIssue('passage_ids', 'multi_passage では passage_ids を2件以上指定してください');
  }
  if (new Set(ids).size !== ids.length) {
    addIssue('passage_ids', 'passage_ids に重複したIDが含まれています');
  }

  const idSet = new Set(ids);
  for (const ev of parseEvidences(row.evidence)) {
    if (ev.passageId && !idSet.has(ev.passageId)) {
      addIssue('evidence', `evidence の "${ev.passageId}::" が passage_ids に含まれていません`);
    }
  }
}

function validateChoices(row: QuestionCsvBase, ctx: z.RefinementCtx<QuestionCsvBase>): void {
  const choices = [row.choice_a, row.choice_b, row.choice_c, row.choice_d];
  if (new Set(choices).size !== choices.length) {
    ctx.addIssue({
      code: 'custom',
      path: ['choice_a'],
      message: '選択肢（choice_a〜choice_d）に同じ内容が含まれています',
    });
  }
}

export const questionCsvRowSchema = questionCsvBaseSchema
  .superRefine(validatePassageRefs, {
    when: whenNoIssuesOn('type', 'passage_ids', 'evidence'),
  })
  .superRefine(validateChoices, {
    when: whenNoIssuesOn('choice_a', 'choice_b', 'choice_c', 'choice_d'),
  })
  .transform(
    (row): Question => ({
      id: row.id,
      setNo: row.set_no,
      qNo: row.q_no,
      type: row.type,
      category: row.category,
      passageIds: parsePassageIds(row.passage_ids),
      question: row.question,
      choices: { A: row.choice_a, B: row.choice_b, C: row.choice_c, D: row.choice_d },
      answer: row.answer,
      translation: row.translation,
      explanation: row.explanation,
      evidences: parseEvidences(row.evidence),
    })
  );

// ---- passages.csv ----
export const passageCsvRowSchema = z
  .object({
    passage_id: requiredString('passage_id'),
    doc_type: docTypeSchema,
    title: optionalString(),
    content: requiredString('content'),
    translation: optionalString(),
  })
  .transform(
    (row): Passage => ({
      passageId: row.passage_id,
      docType: row.doc_type,
      title: row.title,
      content: row.content,
      translation: row.translation,
    })
  );