import { ChevronDown, ChevronUp, FileText, Languages, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { SpeechButton } from '@/components/ui/SpeechButton';
import {
  createRehypeHighlightEvidence,
  findEvidencePassageIds,
  getQuotesForPassage,
} from '@/lib/highlightEvidence';
import { stripMarkdownForSpeech } from '@/lib/speech';
import type { DocType, EvidenceRef, Passage } from '@/types/domain';

interface PassagePaneProps {
  passages: readonly Passage[];
  evidences: readonly EvidenceRef[];
  showEvidence: boolean;
}

const DOC_TYPE_LABELS: Record<DocType, string> = {
  email: 'Email',
  article: 'Article',
  notice: 'Notice',
  table: 'Table',
  chat: 'Chat',
};

const MARKDOWN_COMPONENTS: Components = {
  h1: ({ children }) => (
    <h3 className="mb-2 mt-4 text-base font-bold text-slate-900 first:mt-0">{children}</h3>
  ),
  h2: ({ children }) => (
    <h4 className="mb-2 mt-4 text-sm font-bold text-slate-900 first:mt-0">{children}</h4>
  ),
  h3: ({ children }) => (
    <h5 className="mb-1.5 mt-3 text-sm font-semibold text-slate-900 first:mt-0">{children}</h5>
  ),
  p: ({ children }) => (
    <p className="mb-3 whitespace-pre-line text-sm leading-relaxed text-slate-800 last:mb-0">
      {children}
    </p>
  ),
  ul: ({ children }) => (
    <ul className="mb-3 list-disc space-y-1 pl-5 text-sm leading-relaxed text-slate-800">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="mb-3 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-slate-800">
      {children}
    </ol>
  ),
  blockquote: ({ children }) => (
    <blockquote className="mb-3 border-l-2 border-slate-300 pl-3 text-sm italic text-slate-700">
      {children}
    </blockquote>
  ),
  strong: ({ children }) => <strong className="font-semibold text-slate-950">{children}</strong>,
  em: ({ children }) => <em className="italic text-slate-700">{children}</em>,
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full divide-y divide-slate-200 text-left text-xs">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-slate-50 text-slate-700">{children}</thead>,
  tbody: ({ children }) => <tbody className="divide-y divide-slate-100 bg-white">{children}</tbody>,
  th: ({ children }) => (
    <th className="whitespace-nowrap px-3 py-2 font-semibold text-slate-800">{children}</th>
  ),
  td: ({ children }) => <td className="px-3 py-2 text-slate-700">{children}</td>,
  mark: ({ children }) => (
    <mark className="rounded bg-amber-200/90 px-0.5 font-medium text-slate-950">{children}</mark>
  ),
};

export function PassagePane({ passages, evidences, showEvidence }: PassagePaneProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [showTranslation, setShowTranslation] = useState(false);

  const safeIndex = activeIndex < passages.length ? activeIndex : 0;
  const activePassage = passages[safeIndex];

  const evidencePassageIds = useMemo(
    () => (showEvidence ? findEvidencePassageIds(passages, evidences) : new Set<string>()),
    [evidences, passages, showEvidence]
  );

  const activeQuotes = useMemo(
    () =>
      showEvidence && activePassage
        ? getQuotesForPassage(evidences, activePassage.passageId)
        : [],
    [activePassage, evidences, showEvidence]
  );

  const rehypePlugins = useMemo(
    () => (activeQuotes.length > 0 ? [createRehypeHighlightEvidence(activeQuotes)] : []),
    [activeQuotes]
  );

  if (!activePassage) return null;

  return (
    <section
      aria-label="Reading passage"
      className="overflow-hidden rounded-xl border border-slate-200 bg-white"
    >
      {/* DocumentTabs（複数文書時） */}
      {passages.length > 1 && (
        <div
          role="tablist"
          aria-label="Passage documents"
          className="flex flex-wrap gap-1 border-b border-slate-200 bg-slate-50 px-3 pt-2"
        >
          {passages.map((passage, idx) => {
            const isActive = idx === safeIndex;
            const hasMatch = evidencePassageIds.has(passage.passageId);
            return (
              <button
                key={passage.passageId}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveIndex(idx)}
                className={`inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 px-3 py-2 text-xs font-semibold transition-colors ${
                  isActive
                    ? 'border-slate-200 bg-white text-slate-900'
                    : 'border-transparent bg-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>
                  Document {idx + 1} ({DOC_TYPE_LABELS[passage.docType]})
                </span>
                {hasMatch && (
                  <span
                    title="Contains evidence for this question"
                    className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
                  >
                    <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                    Evidence
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* 文書ヘッダー */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-slate-500" aria-hidden="true" />
          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
            {DOC_TYPE_LABELS[activePassage.docType]}
          </span>
          <span className="font-mono text-xs text-slate-400">{activePassage.passageId}</span>
        </div>

        <div className="flex items-center gap-2">
          {showEvidence && evidencePassageIds.has(activePassage.passageId) && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Evidence Highlighted
            </span>
          )}
          {showEvidence && (
            <SpeechButton
              key={activePassage.passageId}
              text={stripMarkdownForSpeech(activePassage.content)}
              label="Read Passage"
              showRateToggle={false}
            />
          )}
        </div>
      </div>

      {/* MarkdownDocument */}
      <div className="p-5">
        {activePassage.title && (
          <h2 className="mb-3 text-base font-bold text-slate-900">{activePassage.title}</h2>
        )}

        <Markdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={rehypePlugins}
          components={MARKDOWN_COMPONENTS}
        >
          {activePassage.content}
        </Markdown>
      </div>

      {/* PassageTranslationToggle（解答後に表示） */}
      {showEvidence && activePassage.translation && (
        <div className="border-t border-slate-200 bg-slate-50/70 px-5 py-3">
          <button
            type="button"
            aria-expanded={showTranslation}
            onClick={() => setShowTranslation((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
          >
            <Languages className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showTranslation ? 'Hide Passage Translation' : 'Show Passage Translation'}</span>
            {showTranslation ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          {showTranslation && (
            <p className="mt-2.5 whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-3.5 text-xs leading-relaxed text-slate-700">
              {activePassage.translation}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
