import type { Passage, Question, QuizUnit } from '@/types/domain';

/**
 * Question 配列と Passage 配列から出題ユニット（QuizUnit[]）を組み立てる。
 *
 * Step 2 時点では短文（single_blank）を主対象とし、1問 = 1ユニットで構築する。
 * Step 4 で長文読解向けに「passageIds の組み合わせが完全一致する設問を1ユニットにまとめる」
 * グルーピングロジックをここへ追加する予定。
 */
export function buildQuizUnits(
  questions: readonly Question[],
  passages: readonly Passage[] = []
): QuizUnit[] {
  const passageMap = new Map(passages.map((p) => [p.passageId, p]));

  return questions.map((question): QuizUnit => {
    const resolvedPassages = question.passageIds
      .map((id) => passageMap.get(id))
      .filter((p): p is Passage => p !== undefined);

    return {
      unitId: question.id,
      setNo: question.setNo,
      type: question.type,
      passages: resolvedPassages,
      questions: [question],
    };
  });
}
