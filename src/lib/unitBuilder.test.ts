import { describe, expect, it } from 'vitest';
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

  it('passageIds を持つ設問は passageIds の順序通りに Passage を解決し、未登録IDは無視する', () => {
    const q = makeQuestion({
      id: 'S01-Q06',
      type: 'multi_passage',
      passageIds: ['P002', 'P999', 'P001'],
    });
    const p1 = makePassage('P001');
    const p2 = makePassage('P002');

    const units = buildQuizUnits([q], [p1, p2]);

    expect(units).toHaveLength(1);
    expect(units[0]?.passages.map((p) => p.passageId)).toEqual(['P002', 'P001']);
  });
});
