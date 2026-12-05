import { renderToStaticMarkup } from 'react-dom/server';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import samplePassagesCsv from '../../fixtures/passages.sample.csv?raw';
import sampleQuestionsCsv from '../../fixtures/questions.sample.csv?raw';
import { parseCsvText } from '@/lib/csvParser';
import {
  createRehypeHighlightEvidence,
  findEvidencePassageIds,
  getQuotesForPassage,
  normalizeEvidenceQuote,
} from '@/lib/highlightEvidence';

function renderMarkdownWithHighlight(content: string, quotes: string[]): string {
  return renderToStaticMarkup(
    createElement(
      Markdown,
      {
        remarkPlugins: [remarkGfm],
        rehypePlugins: [createRehypeHighlightEvidence(quotes)],
      },
      content
    )
  );
}

describe('normalizeEvidenceQuote & getQuotesForPassage', () => {
  it('Markdown装飾記号や余分な空白を正規化し、指定passageIdの引用のみ抽出する', () => {
    expect(normalizeEvidenceQuote('expect **24 attendees**')).toBe('expect 24 attendees');
    expect(normalizeEvidenceQuote('  line1\n   line2  ')).toBe('line1 line2');

    const quotes = getQuotesForPassage(
      [
        { passageId: 'P001', quote: 'expect **24 attendees**' },
        { passageId: 'P002', quote: 'Free for 20+ boxes' },
        { quote: 'shared quote' },
      ],
      'P001'
    );
    expect(quotes).toEqual(['expect 24 attendees', 'shared quote']);
  });
});

describe('createRehypeHighlightEvidence (react-markdown + remark-gfm 結合テスト)', () => {
  it('太字（<strong>）をまたぐ引用文を HTML 構造を壊さずに <mark> でハイライトできる', () => {
    const md = 'Please deliver the order by **11:30 a.m.** so we can set up.';

    // Markdown記号付き引用でもプレーンテキスト引用でもヒットする
    const html1 = renderMarkdownWithHighlight(md, ['Please deliver the order by **11:30 a.m.**']);
    const html2 = renderMarkdownWithHighlight(md, ['Please deliver the order by 11:30 a.m.']);

    const expected =
      '<p><mark data-evidence="true">Please deliver the order by </mark><strong><mark data-evidence="true">11:30 a.m.</mark></strong> so we can set up.</p>';
    expect(html1).toBe(expected);
    expect(html2).toBe(expected);
  });

  it('GFM テーブルのセル内および斜体注記内のテキストをハイライトできる', () => {
    const md = [
      '| Plan | Delivery Fee |',
      '| --- | --- |',
      '| Executive Box Lunch | Free for 20+ boxes |',
      '',
      '*Note: receive complimentary delivery and a 10% corporate discount.*',
    ].join('\n');

    const html = renderMarkdownWithHighlight(md, [
      'Free for 20+ boxes',
      'a 10% corporate discount',
    ]);

    expect(html).toContain('<td><mark data-evidence="true">Free for 20+ boxes</mark></td>');
    expect(html).toContain(
      '<em>Note: receive complimentary delivery and <mark data-evidence="true">a 10% corporate discount</mark>.</em>'
    );
  });

  it('fixtures サンプルCSVの全長文設問の evidence が該当パッセージ上で確実にハイライトされる', () => {
    const passagesRes = parseCsvText(samplePassagesCsv);
    const questionsRes = parseCsvText(sampleQuestionsCsv);
    if (passagesRes.kind !== 'passages' || questionsRes.kind !== 'questions') {
      throw new Error('Failed to parse sample fixtures');
    }

    const passageMap = new Map(passagesRes.rows.map((p) => [p.passageId, p]));

    for (const q of questionsRes.rows) {
      if (q.evidences.length === 0) continue;

      const unitPassages = q.passageIds
        .map((id) => passageMap.get(id))
        .filter((p) => p !== undefined);

      const matchedIds = findEvidencePassageIds(unitPassages, q.evidences);
      expect(matchedIds.size).toBeGreaterThan(0);

      for (const passage of unitPassages) {
        const quotes = getQuotesForPassage(q.evidences, passage.passageId);
        if (quotes.length === 0) continue;

        const html = renderMarkdownWithHighlight(passage.content, quotes);
        expect(html).toContain('<mark data-evidence="true">');
      }
    }
  });
});
