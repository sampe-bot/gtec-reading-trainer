import type { Passage, Question, QuizUnit } from '@/types/domain';

/**
 * Question 配列と Passage 配列から出題ユニット（QuizUnit[]）を組み立てる。
 *
 * グルーピング規約:
 * - 短文設問（passageIds が空）: 1問 = 1ユニット
 * - 長文設問（passageIds あり）: passageIds の組み合わせ（順序含む）が完全に一致する設問群を
 *   1つのユニットへまとめる（初出位置に配置）
 * - ユニット内の全設問が同一 setNo なら setNo を設定し、混在する場合は undefined
 */
export function buildQuizUnits(
  questions: readonly Question[],
  passages: readonly Passage[] = []
): QuizUnit[] {
  const passageMap = new Map(passages.map((p) => [p.passageId, p]));
  const units: QuizUnit[] = [];
  const passageGroupUnits = new Map<string, QuizUnit>();

  for (const question of questions) {
    if (question.passageIds.length === 0) {
      units.push({
        unitId: question.id,
        setNo: question.setNo,
        type: question.type,
        passages: [],
        questions: [question],
      });
      continue;
    }

    const groupKey = question.passageIds.join('\u0000');
    const existingUnit = passageGroupUnits.get(groupKey);

    if (existingUnit) {
      existingUnit.questions.push(question);
      if (existingUnit.setNo !== undefined && existingUnit.setNo !== question.setNo) {
        delete existingUnit.setNo;
      }
      continue;
    }

    const resolvedPassages = question.passageIds
      .map((id) => passageMap.get(id))
      .filter((p): p is Passage => p !== undefined);

    const newUnit: QuizUnit = {
      unitId: `passage:${question.passageIds.join(',')}`,
      setNo: question.setNo,
      type: question.type,
      passages: resolvedPassages,
      questions: [question],
    };
    passageGroupUnits.set(groupKey, newUnit);
    units.push(newUnit);
  }

  return units;
}
