import type { Question } from '@/types/domain';

export interface SpeakOptions {
  rate?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

/**
 * 設問文の空所（____）に正解語句を埋め込んだ完成英文を生成する。
 */
export function buildSpokenSentence(question: Pick<Question, 'question' | 'choices' | 'answer'>): string {
  const answerText = question.choices[question.answer];
  if (/_{3,}/.test(question.question)) {
    return question.question.replace(/_{3,}/g, answerText).replace(/\s+/g, ' ').trim();
  }
  return question.question.replace(/\s+/g, ' ').trim();
}

/**
 * 長文パッセージの Markdown 記法を読み上げ用の自然なテキストへ整形する。
 */
export function stripMarkdownForSpeech(markdown: string): string {
  return markdown
    .replace(/^\s*\|?[\s:-]+\|[\s|:-]*$/gm, '') // GFM テーブル区切り行
    .replace(/\|/g, ', ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*|__|~~|`/g, '')
    .replace(/(^|[\s(])\*([^*]+)\*(?=[\s).,!?;:]|$)/g, '$1$2')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/\n+/g, '. ')
    .replace(/\.\s*\./g, '.')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface VoiceLike {
  lang: string;
  name: string;
  localService?: boolean;
}

/**
 * 利用可能な音声一覧から英語音声を優先度順に選択する。
 * 優先順: en-US > en-GB > その他の en-*（同優先度内では localService をやや優先）
 */
export function pickEnglishVoice<T extends VoiceLike>(voices: readonly T[]): T | undefined {
  const score = (v: T): number => {
    const lang = v.lang.toLowerCase();
    if (!lang.startsWith('en')) return -1;
    let base = 10;
    if (lang === 'en-us' || lang.startsWith('en-us-')) base = 30;
    else if (lang === 'en-gb' || lang.startsWith('en-gb-')) base = 20;
    const localBonus = v.localService ? 1 : 0;
    return base + localBonus;
  };

  let best: T | undefined;
  let bestScore = -1;
  for (const voice of voices) {
    const s = score(voice);
    if (s > bestScore) {
      best = voice;
      bestScore = s;
    }
  }
  return best;
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

export function stopSpeech(): void {
  if (!isSpeechSupported()) return;
  window.speechSynthesis.cancel();
}

export function speakEnglish(text: string, options: SpeakOptions = {}): boolean {
  if (!isSpeechSupported()) return false;
  const trimmed = text.trim();
  if (!trimmed) return false;

  const synth = window.speechSynthesis;
  synth.cancel();

  const utterance = new window.SpeechSynthesisUtterance(trimmed);
  utterance.lang = 'en-US';
  utterance.rate = options.rate ?? 1;

  const voice = pickEnglishVoice(synth.getVoices());
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  }

  utterance.onstart = () => options.onStart?.();
  utterance.onend = () => options.onEnd?.();
  utterance.onerror = () => options.onError?.();

  synth.speak(utterance);
  return true;
}
