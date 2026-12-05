import { z } from 'zod';
import { 
  CHOICE_KEYS, DOC_TYPES, QUESTION_TYPES, 
  type EvidenceRef, type Passage, type Question 
} from '../types/domain';

const questionTypeSchema = z.enum(QUESTION_TYPES);
const docTypeSchema = z.enum(DOC_TYPES);
const choiceKeySchema = z
  .string({ error: 'answerはA〜Dのいずれかを指定してください' })
  .trim()
  .toUpperCase()
  .pipe(z.enum(CHOICE_KEYS, { error: 'answerはA〜Dのいずれかを指定してください' }));

  function parseEvidences(raw: string): EvidenceRef[] {
  return raw
    .split('||')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((item) => {
      const m = item.match(/^([A-Za-z0-9_-]+)::([\s\S]+)$/);
      return m ? { passageId: m[1], quote: m[2].trim() } : { quote: item };
    });
}

const positiveIntField = (name: string) =>
  z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
    z.coerce
      .number({ error: `${name}は1以上の整数を入力してください` })
      .int(`${name}は整数で入力してください`)
      .positive(`${name}は1以上の整数を入力してください`)
  );

const validateCrossFields = (
  row: { type: Question['type']; passage_ids: string },
  ctx: z.RefinementCtx
) => {
  const ids = row.passage_ids.split(',').map((s) => s.trim()).filter(Boolean);
  if (row.type === 'single_blank' && ids.length > 0) {
    ctx.addIssue({
      code: 'custom',
      path: ['passage_ids'],
      message: 'single_blank では passage_ids を空にしてください',
    });
  }
  if (row.type !== 'single_blank' && ids.length === 0) {
    ctx.addIssue({
      code: 'custom',
      path: ['passage_ids'],
      message: `${row.type} では passage_ids が1件以上必要です`,
    });
  }
  if (row.type === 'multi_passage' && ids.length < 2) {
    ctx.addIssue({
      code: 'custom',
      path: ['passage_ids'],
      message: 'multi_passage では passage_ids を2件以上指定してください',
    });
  }
  if (new Set(ids).size !== ids.length) {
    ctx.addIssue({
      code: 'custom',
      path: ['passage_ids'],
      message: 'passage_ids に重複したIDが含まれています',
    });
  }
};

export const questionCsvRowSchema = z
  .object({
    id: z.string().trim().min(1, 'idは必須です'),
    set_no: positiveIntField('set_no'),
    q_no: positiveIntField('q_no'),
    type: z.string().trim().pipe(questionTypeSchema),
    category: z.string().trim().min(1, 'categoryは必須です'),
    passage_ids: z.string().optional().default(''),
    question: z.string().trim().min(1, 'questionは必須です'),
    choice_a: z.string().trim().min(1, 'choice_aは必須です'),
    choice_b: z.string().trim().min(1, 'choice_bは必須です'),
    choice_c: z.string().trim().min(1, 'choice_cは必須です'),
    choice_d: z.string().trim().min(1, 'choice_dは必須です'),
    answer: choiceKeySchema,
    translation: z.string().trim().default(''),
    explanation: z.string().trim().default(''),
    evidence: z.string().trim().optional().default(''),
  })
  .superRefine(validateCrossFields)
  .transform(
    (row): Question => ({
      id: row.id,
      setNo: row.set_no,
      qNo: row.q_no,
      type: row.type,
      category: row.category,
      passageIds: row.passage_ids
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      question: row.question,
      choices: {
        A: row.choice_a,
        B: row.choice_b,
        C: row.choice_c,
        D: row.choice_d,
      },
      answer: row.answer,
      translation: row.translation,
      explanation: row.explanation,
      evidences: parseEvidences(row.evidence),
    })
  );

export const passageCsvRowSchema = z
  .object({
    passage_id: z.string().trim().min(1, 'passage_idは必須です'),
    doc_type: z.string().trim().pipe(docTypeSchema),
    title: z.string().trim().optional().default(''),
    content: z.string().trim().min(1, 'contentは必須です'),
    translation: z.string().trim().optional().default(''),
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
