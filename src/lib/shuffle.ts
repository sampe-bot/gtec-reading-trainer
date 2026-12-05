import { CHOICE_KEYS, type ChoiceKey } from '@/types/domain';

export type RandomFn = () => number;

/**
 * テスト再現用の擬似乱数生成器（Mulberry32）。
 * 同じ seed を渡せば常に同じ [0, 1) の乱数列を返す。
 */
export function createSeededRng(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Fisher-Yates シャッフル（元の配列を変更せず新しい配列を返す）。
 */
export function shuffle<T>(items: readonly T[], rng: RandomFn = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const current = result[i];
    const target = result[j];
    if (current !== undefined && target !== undefined) {
      result[i] = target;
      result[j] = current;
    }
  }
  return result;
}

/** 4択の選択肢キー（A〜D）をシャッフルして返す */
export function shuffleChoiceKeys(rng: RandomFn = Math.random): ChoiceKey[] {
  return shuffle(CHOICE_KEYS, rng);
}
