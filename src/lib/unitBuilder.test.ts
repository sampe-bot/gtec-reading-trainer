import { describe, expect, it } from 'vitest';
import samplePassagesCsv from '../../fixtures/passages.sample.csv?raw';
import sampleQuestionsCsv from '../../fixtures/questions.sample.csv?raw';
import { parseCsvText } from '@/lib/csvParser';
import { buildQuizUnits } from '@/lib/unitBuilder';
import type { Passage, Question } from '@/types/domain';

function makeQuestion(overrides: Partial<Question> = {}): Question {
  return {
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
    ...overrides,
  };
}

function makePassage(passageId: string): Passage {
  return {
    passageId,
    docType: 'email',
    title: `Title ${passageId}`,
    content: `Content ${passageId}`,
    translation: `Translation ${passageId}`,
  };
}

describe('buildQuizUnits', () => {
  it('短文設問（single_blank）を元の順序のまま 1問 = 1ユニット で組み立てる', () => {
    const q1 = makeQuestion({ id: 'S01-Q01', setNo: 1, qNo: 1 });
    const q2 = makeQuestion({ id: 'S01-Q02', setNo: 1, qNo: 2 });
    const q3 = makeQuestion({ id: 'S02-Q01', setNo: 2, qNo: 1 });

    const units = buildQuizUnits([q1, q2, q3]);

    expect(units).toHaveLength(3);
    expect(units.map((u) => u.unitId)).toEqual(['S01-Q01', 'S01-Q02', 'S02-Q01']);
    expect(units[0]).toEqual({
      unitId: 'S01-Q01',
      setNo: 1,
      type: 'single_blank',
      passages: [],
      questions: [q1],
    });
    expect(units[2]?.setNo).toBe(2);
  });

  it('空配列を渡した場合は空配列を返す', () => {
    expect(buildQuizUnits([])).toEqual([]);
  });

  it('passageIds の組み合わせ（順序含む）が完全に一致する設問だけを1ユニットにまとめる', () => {
    const p1 = makePassage('P001');
    const p2 = makePassage('P002');

    const q1 = makeQuestion({ id: 'S01-Q04', type: 'single_passage', passageIds: ['P001'] });
    const q2 = makeQuestion({ id: 'S01-Q05', type: 'single_passage', passageIds: ['P001'] });
    const q3 = makeQuestion({
      id: 'S01-Q06',
      type: 'multi_passage',
      passageIds: ['P001', 'P002'],
    });
    const q4 = makeQuestion({
      id: 'S01-Q07',
      type: 'multi_passage',
      passageIds: ['P001', 'P002'],
    });
    // 順序が逆なので別ユニットになる
    const q5 = makeQuestion({
      id: 'S01-Q08',
      type: 'multi_passage',
      passageIds: ['P002', 'P001'],
    });

    const units = buildQuizUnits([q1, q2, q3, q4, q5], [p1, p2]);

    expect(units).toHaveLength(3);
    expect(units[0]?.questions.map((q) => q.id)).toEqual(['S01-Q04', 'S01-Q05']);
    expect(units[0]?.passages.map((p) => p.passageId)).toEqual(['P001']);

    expect(units[1]?.questions.map((q) => q.id)).toEqual(['S01-Q06', 'S01-Q07']);
    expect(units[1]?.passages.map((p) => p.passageId)).toEqual(['P001', 'P002']);

    expect(units[2]?.questions.map((q) => q.id)).toEqual(['S01-Q08']);
    expect(units[2]?.passages.map((p) => p.passageId)).toEqual(['P002', 'P001']);
  });

  it('同一 passageIds ユニット内で複数 setNo が混在した場合は setNo を undefined にする', () => {
    const p1 = makePassage('P001');
    const q1 = makeQuestion({ id: 'S01-Q04', setNo: 1, type: 'single_passage', passageIds: ['P001'] });
    const q2 = makeQuestion({ id: 'S02-Q04', setNo: 2, type: 'single_passage', passageIds: ['P001'] });

    const units = buildQuizUnits([q1, q2], [p1]);

    expect(units).toHaveLength(1);
    expect(units[0]?.setNo).toBeUndefined();
    expect(units[0]?.questions.map((q) => q.id)).toEqual(['S01-Q04', 'S02-Q04']);
  });

  it('fixtures サンプルCSV（8問）を短文3＋単一長文1＋複数長文1＋長文空所1の計6ユニットへ組み立てる', () => {
    const passagesRes = parseCsvText(samplePassagesCsv);
    const questionsRes = parseCsvText(sampleQuestionsCsv);
    if (passagesRes.kind !== 'passages' || questionsRes.kind !== 'questions') {
      throw new Error('Failed to parse fixtures');
    }

    const units = buildQuizUnits(questionsRes.rows, passagesRes.rows);

    expect(units).toHaveLength(6);
    expect(units.map((u) => u.questions.map((q) => q.id))).toEqual([
      ['S01-Q01'],
      ['S01-Q02'],
      ['S01-Q03'],
      ['S01-Q04', 'S01-Q05'],
      ['S01-Q06', 'S01-Q07'],
      ['S01-Q08'],
    ]);
  });
});
