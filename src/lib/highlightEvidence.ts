import type { EvidenceRef, Passage } from '@/types/domain';

export interface HastTextNode {
  type: 'text';
  value: string;
}

export interface HastElementNode {
  type: 'element';
  tagName: string;
  properties?: Record<string, unknown>;
  children: HastNode[];
}

export interface HastRootNode {
  type: 'root';
  children: HastNode[];
}

export type HastNode = HastRootNode | HastElementNode | HastTextNode | { type: string; children?: HastNode[] };

interface MatchRange {
  start: number;
  end: number;
}

const BLOCK_TAGS = new Set([
  'p',
  'td',
  'th',
  'li',
  'blockquote',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'pre',
]);

/**
 * Markdown インライン装飾記号（**, __, *, _, `）を取り除き、
 * 連続空白・改行を単一スペースに正規化する。
 */
export function normalizeEvidenceQuote(raw: string): string {
  return raw
    .replace(/\*\*|__|~~|`/g, '')
    .replace(/(^|[\s(])\*([^*]+)\*(?=[\s).,!?;:]|$)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 指定 passageId に適用すべき引用文字列一覧（正規化済み・重複除外）を返す */
export function getQuotesForPassage(
  evidences: readonly EvidenceRef[],
  passageId: string
): string[] {
  const quotes: string[] = [];
  const seen = new Set<string>();

  for (const ev of evidences) {
    if (ev.passageId !== undefined && ev.passageId !== passageId) {
      continue;
    }
    const normalized = normalizeEvidenceQuote(ev.quote);
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      quotes.push(normalized);
    }
  }
  return quotes;
}

/**
 * テキスト内で quotes に一致する全範囲（[start, end)）を大文字小文字無視で検出し、
 * 重なりをマージして昇順で返す。
 */
export function findMatchRanges(text: string, normalizedQuotes: readonly string[]): MatchRange[] {
  const lowerText = text.toLowerCase();
  const ranges: MatchRange[] = [];

  for (const quote of normalizedQuotes) {
    const lowerQuote = quote.toLowerCase();
    if (!lowerQuote) continue;

    let searchFrom = 0;
    while (searchFrom < lowerText.length) {
      const idx = lowerText.indexOf(lowerQuote, searchFrom);
      if (idx === -1) break;
      ranges.push({ start: idx, end: idx + lowerQuote.length });
      searchFrom = idx + lowerQuote.length;
    }
  }

  if (ranges.length <= 1) return ranges;

  ranges.sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: MatchRange[] = [];
  for (const range of ranges) {
    const prev = merged[merged.length - 1];
    if (prev && range.start <= prev.end) {
      prev.end = Math.max(prev.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}

/**
 * どのパッセージに根拠テキストが含まれているかを判定する（文書タブのバッジ表示用）。
 */
export function findEvidencePassageIds(
  passages: readonly Passage[],
  evidences: readonly EvidenceRef[]
): Set<string> {
  const matched = new Set<string>();
  for (const passage of passages) {
    const quotes = getQuotesForPassage(evidences, passage.passageId);
    if (quotes.length === 0) continue;
    const normalizedContent = normalizeEvidenceQuote(passage.content);
    if (findMatchRanges(normalizedContent, quotes).length > 0) {
      matched.add(passage.passageId);
    }
  }
  return matched;
}

interface TextSlot {
  parent: HastElementNode | HastRootNode;
  node: HastTextNode;
}

interface CharMapping {
  slotIndex: number;
  charIndex: number;
}

function isElementNode(node: HastNode): node is HastElementNode {
  return node.type === 'element' && 'tagName' in node && Array.isArray(node.children);
}

function isTextNode(node: HastNode): node is HastTextNode {
  return node.type === 'text' && 'value' in node && typeof node.value === 'string';
}

function collectTextSlots(
  parent: HastElementNode | HastRootNode,
  slots: TextSlot[]
): void {
  for (const child of parent.children) {
    if (isTextNode(child)) {
      slots.push({ parent, node: child });
    } else if (isElementNode(child) && child.tagName !== 'mark' && !BLOCK_TAGS.has(child.tagName)) {
      collectTextSlots(child, slots);
    }
  }
}

/**
 * ブロック要素内の複数テキストノードをまたいで根拠箇所を <mark> で囲む。
 * 連続する空白・改行を 1 スペースとして照合するため、Markdown の改行や太字またぎでもヒットする。
 */
function highlightBlockElement(
  block: HastElementNode,
  normalizedQuotes: readonly string[]
): void {
  const slots: TextSlot[] = [];
  collectTextSlots(block, slots);
  if (slots.length === 0) return;

  let normalizedText = '';
  const map: CharMapping[] = [];
  let prevWasSpace = false;

  for (let slotIndex = 0; slotIndex < slots.length; slotIndex++) {
    const slot = slots[slotIndex];
    if (!slot) continue;
    const value = slot.node.value;

    for (let charIndex = 0; charIndex < value.length; charIndex++) {
      const ch = value[charIndex];
      if (ch === undefined) continue;
      if (/\s/.test(ch)) {
        if (!prevWasSpace && normalizedText.length > 0) {
          normalizedText += ' ';
          map.push({ slotIndex, charIndex });
          prevWasSpace = true;
        }
      } else {
        normalizedText += ch;
        map.push({ slotIndex, charIndex });
        prevWasSpace = false;
      }
    }
  }

  const ranges = findMatchRanges(normalizedText, normalizedQuotes);
  if (ranges.length === 0) return;

  // 各テキストノードごとのハイライト文字範囲を算出
  const slotRanges = new Map<number, MatchRange[]>();
  for (const range of ranges) {
    const startMap = map[range.start];
    const endMap = map[range.end - 1];
    if (!startMap || !endMap) continue;

    for (let sIdx = startMap.slotIndex; sIdx <= endMap.slotIndex; sIdx++) {
      const slot = slots[sIdx];
      if (!slot) continue;
      const localStart = sIdx === startMap.slotIndex ? startMap.charIndex : 0;
      const localEnd =
        sIdx === endMap.slotIndex ? endMap.charIndex + 1 : slot.node.value.length;
      if (localStart >= localEnd) continue;

      const list = slotRanges.get(sIdx) ?? [];
      list.push({ start: localStart, end: localEnd });
      slotRanges.set(sIdx, list);
    }
  }

  // 該当テキストノードを [text, <mark>, text, ...] に分割置換
  for (const [slotIndex, rawRanges] of slotRanges.entries()) {
    const slot = slots[slotIndex];
    if (!slot) continue;

    const sorted = [...rawRanges].sort((a, b) => a.start - b.start);
    const merged: MatchRange[] = [];
    for (const r of sorted) {
      const prev = merged[merged.length - 1];
      if (prev && r.start <= prev.end) {
        prev.end = Math.max(prev.end, r.end);
      } else {
        merged.push({ ...r });
      }
    }

    const text = slot.node.value;
    const replacement: HastNode[] = [];
    let cursor = 0;

    for (const r of merged) {
      if (r.start > cursor) {
        replacement.push({ type: 'text', value: text.slice(cursor, r.start) });
      }
      replacement.push({
        type: 'element',
        tagName: 'mark',
        properties: { 'data-evidence': 'true' },
        children: [{ type: 'text', value: text.slice(r.start, r.end) }],
      });
      cursor = r.end;
    }

    if (cursor < text.length) {
      replacement.push({ type: 'text', value: text.slice(cursor) });
    }

    const childIdx = slot.parent.children.indexOf(slot.node);
    if (childIdx !== -1) {
      slot.parent.children.splice(childIdx, 1, ...replacement);
    }
  }
}

function walkHast(node: HastNode, normalizedQuotes: readonly string[]): void {
  if (isElementNode(node)) {
    if (BLOCK_TAGS.has(node.tagName)) {
      highlightBlockElement(node, normalizedQuotes);
    }
    for (const child of node.children) {
      walkHast(child, normalizedQuotes);
    }
    return;
  }

  if ('children' in node && Array.isArray(node.children)) {
    for (const child of node.children) {
      walkHast(child, normalizedQuotes);
    }
  }
}

/**
 * react-markdown の rehypePlugins に渡せる根拠ハイライトプラグインを生成する。
 */
export function createRehypeHighlightEvidence(quotes: readonly string[]) {
  const normalizedQuotes = quotes
    .map(normalizeEvidenceQuote)
    .filter(Boolean);

  return function rehypeHighlightEvidence() {
    return (tree: HastRootNode): void => {
      if (normalizedQuotes.length === 0) return;
      walkHast(tree, normalizedQuotes);
    };
  };
}
