import { describe, expect, it } from 'vitest';
import {
  buildSpokenSentence,
  pickEnglishVoice,
  stripMarkdownForSpeech,
  type VoiceLike,
} from '@/lib/speech';

describe('buildSpokenSentence', () => {
  it('空所（____）に正解語句を埋め込んだ完成英文を返す', () => {
    const sentence = buildSpokenSentence({
      question: 'Please ____ the revised budget proposal by Thursday.',
      choices: { A: 'submit', B: 'submission', C: 'submitting', D: 'submitted' },
      answer: 'A',
    });

    expect(sentence).toBe('Please submit the revised budget proposal by Thursday.');
  });

  it('空所がない長文設問はそのまま整形して返す', () => {
    const sentence = buildSpokenSentence({
      question: '  By what time does Ms. Sato want the lunch order delivered?  ',
      choices: { A: '11:00', B: '11:30', C: '12:00', D: '1:00' },
      answer: 'B',
    });

    expect(sentence).toBe('By what time does Ms. Sato want the lunch order delivered?');
  });
});

describe('stripMarkdownForSpeech', () => {
  it('Markdown 装飾や GFM テーブル記法を読み上げ向けテキストへ整形する', () => {
    const md = [
      '**Notice to All Tenants**',
      '',
      'Please deliver the order by **11:30 a.m.**',
      '| Plan | Price |',
      '| --- | --- |',
      '| Standard | $14 |',
    ].join('\n');

    const result = stripMarkdownForSpeech(md);
    expect(result).not.toContain('**');
    expect(result).not.toContain('---');
    expect(result).not.toContain('|');
    expect(result).toContain('Notice to All Tenants');
    expect(result).toContain('11:30 a.m.');
    expect(result).toContain('Standard');
  });
});

describe('pickEnglishVoice', () => {
  it('en-US > en-GB > その他 en-* の優先度で英語音声を選択する', () => {
    const voices: VoiceLike[] = [
      { lang: 'ja-JP', name: 'Kyoko', localService: true },
      { lang: 'en-AU', name: 'Karen', localService: true },
      { lang: 'en-GB', name: 'Daniel', localService: true },
      { lang: 'en-US', name: 'Samantha', localService: true },
    ];

    expect(pickEnglishVoice(voices)?.name).toBe('Samantha');
    expect(pickEnglishVoice(voices.slice(0, 3))?.name).toBe('Daniel');
    expect(pickEnglishVoice(voices.slice(0, 2))?.name).toBe('Karen');
    expect(pickEnglishVoice([voices[0]!])).toBeUndefined();
  });
});
