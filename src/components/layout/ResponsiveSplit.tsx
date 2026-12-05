import { BookOpen, HelpCircle, Sparkles } from 'lucide-react';
import { useState, type ReactNode } from 'react';

interface ResponsiveSplitProps {
  hasPassage: boolean;
  passage: ReactNode;
  question: ReactNode;
  hasEvidence?: boolean;
}

export function ResponsiveSplit({
  hasPassage,
  passage,
  question,
  hasEvidence = false,
}: ResponsiveSplitProps) {
  const [mobileTab, setMobileTab] = useState<'passage' | 'question'>('passage');

  if (!hasPassage) {
    return <div className="mx-auto max-w-3xl">{question}</div>;
  }

  return (
    <div className="space-y-4">
      {/* モバイル・タブレット（< lg）用の上部タブ切替 */}
      <div
        role="tablist"
        aria-label="Practice pane switcher"
        className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 lg:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'passage'}
          onClick={() => setMobileTab('passage')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
            mobileTab === 'passage'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Passage</span>
          {hasEvidence && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
              <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
              Evidence
            </span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'question'}
          onClick={() => setMobileTab('question')}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
            mobileTab === 'question'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Question</span>
        </button>
      </div>

      {/* モバイル表示（選択中ペインのみ） */}
      <div className="lg:hidden">{mobileTab === 'passage' ? passage : question}</div>

      {/* PC 表示（左右 2 ペイン、左ペインは追従スクロール） */}
      <div className="hidden lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
        <div className="lg:sticky lg:top-20 lg:col-span-7 lg:max-h-[calc(100vh-6.5rem)] lg:overflow-y-auto lg:pr-1">
          {passage}
        </div>
        <div className="lg:col-span-5">{question}</div>
      </div>
    </div>
  );
}
