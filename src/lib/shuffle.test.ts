import { describe, expect, it } from 'vitest';
import { createSeededRng, shuffle, shuffleChoiceKeys } from '@/lib/shuffle';
import { CHOICE_KEYS } from '@/types/domain';

describe('shuffle', () => {
  it('元の配列を変更せず、全要素を保持した新しい配列を返す', () => {
    const original = [1, 2, 3, 4, 5, 6];
    const snapshot = [...original];

    const shuffled = shuffle(original, createSeededRng(42));

    expect(original).toEqual(snapshot);
    expect(shuffled).not.toBe(original);
    expect(shuffled).toHaveLength(original.length);
    expect([...shuffled].sort((a, b) => a - b)).toEqual(original);
  });

  it('同じシードからは常に同じ並び順を生成する（決定論的）', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f'];
    const run1 = shuffle(items, createSeededRng(12345));
    const run2 = shuffle(items, createSeededRng(12345));
    const run3 = shuffle(items, createSeededRng(99999));

    expect(run1).toEqual(run2);
    expect(run1).not.toEqual(run3);
  });

  it('空配列・1要素配列を安全に処理する', () => {
    expect(shuffle([], createSeededRng(1))).toEqual([]);
    expect(shuffle(['only'], createSeededRng(1))).toEqual(['only']);
  });
});

describe('shuffleChoiceKeys', () => {
  it('A〜D の4キーを重複・欠落なくシャッフルして返す', () => {
    const keys = shuffleChoiceKeys(createSeededRng(7));

    expect(keys).toHaveLength(4);
    expect([...keys].sort()).toEqual([...CHOICE_KEYS]);
    expect(keys).toEqual(shuffleChoiceKeys(createSeededRng(7)));
  });
});
