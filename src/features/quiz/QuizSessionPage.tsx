import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Clock,
  LogOut,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ResponsiveSplit } from '@/components/layout/ResponsiveSplit';
import { SpeechButton } from '@/components/ui/SpeechButton';
import { db } from '@/db/database';
import { bookmarkRepository } from '@/db/repositories';
import { PassagePane } from '@/features/quiz/PassagePane';
import {
  buildQuizPath,
  loadQuizContent,
  parseQuizSearchParams,
} from '@/features/quiz/quizQuery';
import { formatDuration } from '@/lib/format';
import { buildSpokenSentence, stopSpeech } from '@/lib/speech';
import { getOverallQuestionIndex, useQuizStore } from '@/stores/useQuizStore';
import { useSettingsStore } from '@/stores/useSettingsStore';
import { CHOICE_KEYS, type ChoiceKey, type Question } from '@/types/domain';

function renderQuestionStem(question: Question, isAnswered: boolean) {
  const correctText = question.choices[question.answer];
  if (!isAnswered || !/_{3,}/.test(question.question)) {
    return question.question;
  }
  const parts = question.question.split(/(_{3,})/);
  return parts.map((part, idx) =>
    /^_{3,}$/.test(part) ? (
      <span
        key={idx}
        className="mx-0.5 inline-block rounded bg-emerald-100 px-1.5 py-0.5 font-semibold text-emerald-900 underline decoration-emerald-500 underline-offset-2"
      >
        {correctText}
      </span>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

export function QuizSessionPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryKey = searchParams.toString();
  const query = useMemo(() => parseQuizSearchParams(new URLSearchParams(queryKey)), [queryKey]);

  const shuffleChoices = useSettingsStore((s) => s.shuffleChoices);
  const {
    status,
    title,
    units,
    currentUnitIndex,
    currentQuestionIndex,
    totalQuestions,
    choiceOrders,
    answers,
    startedAt,
    isSubmitting,
    startSession,
    submitAnswer,
    nextQuestion,
    abandonSession,
    reset,
  } = useQuizStore();

  const [loadResult, setLoadResult] = useState<{
    queryKey: string;
    state: 'ready' | 'empty' | 'error';
    message?: string;
  } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [confirmExit, setConfirmExit] = useState(false);

  const availableSets = useLiveQuery(async () => {
    const all = await db.questions.toArray();
    return [...new Set(all.map((q) => q.setNo))].sort((a, b) => a - b);
  });

  // URL クエリからセッションを開始（同期 setState を避け、非同期完了時のみ状態を更新）
  useEffect(() => {
    if (!query) {
      reset();
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const content = await loadQuizContent(query);
        if (cancelled) return;

        if (content.questions.length === 0) {
          reset();
          setLoadResult({
            queryKey,
            state: 'empty',
            message: `No questions found for "${content.title}".`,
          });
          return;
        }

        await startSession({
          mode: query.mode,
          title: content.title,
          questions: content.questions,
          passages: content.passages,
          ...(query.setNo !== undefined ? { setNo: query.setNo } : {}),
          ...(query.category !== undefined ? { category: query.category } : {}),
          shuffleChoices,
        });
        if (cancelled) return;
        setNow(Date.now());
        setConfirmExit(false);
        setLoadResult({ queryKey, state: 'ready' });
      } catch (error) {
        if (cancelled) return;
        setLoadResult({
          queryKey,
          state: 'error',
          message: error instanceof Error ? error.message : 'Failed to start practice.',
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [query, queryKey, reset, shuffleChoices, startSession]);

  // 経過タイマー（コールバック内のみで now を更新）
  useEffect(() => {
    if (status !== 'active' || startedAt === null) return;
    const id = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [status, startedAt]);

  const loadState = !query
    ? 'idle'
    : loadResult?.queryKey !== queryKey
      ? 'loading'
      : loadResult.state;
  const elapsedMs = startedAt !== null ? Math.max(0, now - startedAt) : 0;

  const currentUnit = units[currentUnitIndex];
  const currentQuestion = currentUnit?.questions[currentQuestionIndex];
  const currentAnswer = currentQuestion ? answers[currentQuestion.id] : undefined;
  const displayChoiceOrder = useMemo<ChoiceKey[]>(
    () => (currentQuestion ? choiceOrders[currentQuestion.id] : undefined) ?? [...CHOICE_KEYS],
    [choiceOrders, currentQuestion]
  );

  const isBookmarked = useLiveQuery(
    async () => (currentQuestion ? bookmarkRepository.isBookmarked(currentQuestion.id) : false),
    [currentQuestion?.id],
    false
  );

  // PC向けキーボードショートカット（1〜4で選択、Enterで次へ）
  useEffect(() => {
    if (loadState !== 'ready' || status !== 'active' || !currentQuestion) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (!currentAnswer && ['1', '2', '3', '4'].includes(event.key)) {
        const idx = Number(event.key) - 1;
        const key = displayChoiceOrder[idx];
        if (key) {
          event.preventDefault();
          void submitAnswer(currentQuestion.id, key);
        }
      } else if (currentAnswer && event.key === 'Enter') {
        event.preventDefault();
        void nextQuestion().then((completedId) => {
          if (completedId) {
            void navigate(`/result/${completedId}`, { replace: true });
          }
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    currentAnswer,
    currentQuestion,
    displayChoiceOrder,
    loadState,
    navigate,
    nextQuestion,
    status,
    submitAnswer,
  ]);

  const handleToggleBookmark = async () => {
    if (!currentQuestion) return;
    await bookmarkRepository.toggle(currentQuestion.id);
  };

  const handleNext = async () => {
    stopSpeech();
    const completedSessionId = await nextQuestion();
    if (completedSessionId) {
      void navigate(`/result/${completedSessionId}`, { replace: true });
    }
  };

  const handleConfirmExit = async () => {
    stopSpeech();
    await abandonSession();
    void navigate('/');
  };

  if (!query) {
    return (
      <div className="space-y-4">
        <header className="space-y-1">
          <h1 className="text-xl font-bold text-slate-900">Practice</h1>
          <p className="text-sm text-slate-600">
            Choose a practice set below or start a review session from the Dashboard.
          </p>
        </header>

        {availableSets && availableSets.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {availableSets.map((setNo) => (
              <Link
                key={setNo}
                to={buildQuizPath({ mode: 'set', setNo })}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-sm font-semibold text-slate-900 transition-colors hover:border-slate-400"
              >
                <span>Set {setNo}</span>
                <ArrowRight className="h-4 w-4 text-slate-500" aria-hidden="true" />
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
            <p className="text-sm text-slate-600">
              No questions imported yet. Import a CSV file on Data Sync to begin practicing.
            </p>
            <Link
              to="/data-sync"
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Go to Data Sync
            </Link>
          </div>
        )}
      </div>
    );
  }

  if (loadState === 'loading') {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
        Loading practice session...
      </div>
    );
  }

  if (loadState === 'error') {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900">
        <p className="font-semibold">Could not start session</p>
        <p className="mt-1">{loadResult?.message ?? 'Failed to start practice.'}</p>
        <Link
          to="/"
          className="mt-4 inline-flex rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white"
        >
          Back to Dashboard
        </Link>
      </div>
    );
  }

  if (loadState === 'empty' || !currentUnit || !currentQuestion) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
        <p className="text-sm font-medium text-slate-800">
          {loadResult?.message ?? 'No questions available for this session.'}
        </p>
        <Link
          to="/"
          className="mt-4 inline-flex rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const hasPassage = currentUnit.passages.length > 0;
  const overallIndex = getOverallQuestionIndex(units, currentUnitIndex, currentQuestionIndex);
  const answeredCount = Object.keys(answers).length;
  const progressPercent =
    totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;
  const isLastQuestion = overallIndex === totalQuestions - 1;
  const unitQuestionCount = currentUnit.questions.length;

  const questionPane = (
    <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-slate-900 px-2.5 py-0.5 font-mono font-semibold text-white">
            {currentQuestion.id}
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
            {currentQuestion.category}
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-500">
            {currentQuestion.type}
          </span>
        </div>

        {unitQuestionCount > 1 && (
          <span className="rounded-full bg-sky-50 px-2.5 py-0.5 font-semibold text-sky-800">
            Passage Q{currentQuestionIndex + 1} / {unitQuestionCount}
          </span>
        )}
      </div>

      <p className="mt-4 text-base font-medium leading-relaxed text-slate-900 sm:text-lg">
        {renderQuestionStem(currentQuestion, Boolean(currentAnswer))}
      </p>

      {/* ChoiceList */}
      <div className="mt-5 space-y-2.5">
        {displayChoiceOrder.map((originalKey, index) => {
          const displayLabel = CHOICE_KEYS[index] ?? originalKey;
          const choiceText = currentQuestion.choices[originalKey];
          const isSelected = currentAnswer?.selectedKey === originalKey;
          const isCorrectChoice = currentQuestion.answer === originalKey;

          let buttonStyle =
            'border-slate-200 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50';
          if (currentAnswer) {
            if (isCorrectChoice) {
              buttonStyle = 'border-emerald-500 bg-emerald-50 text-emerald-950';
            } else if (isSelected) {
              buttonStyle = 'border-rose-400 bg-rose-50 text-rose-950';
            } else {
              buttonStyle = 'border-slate-200 bg-slate-50/70 text-slate-500';
            }
          }

          return (
            <button
              key={originalKey}
              type="button"
              disabled={Boolean(currentAnswer) || isSubmitting}
              onClick={() => void submitAnswer(currentQuestion.id, originalKey)}
              className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors disabled:cursor-default ${buttonStyle}`}
            >
              <div className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-current/20 text-xs font-bold">
                  {displayLabel}
                </span>
                <span className="pt-0.5 font-medium">{choiceText}</span>
              </div>

              {currentAnswer && isCorrectChoice && (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
              )}
              {currentAnswer && isSelected && !isCorrectChoice && (
                <XCircle className="h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>

      {/* ExplanationPanel */}
      {currentAnswer && (
        <div className="mt-6 space-y-4 border-t border-slate-200 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className={`flex flex-1 items-center gap-2 rounded-lg px-3.5 py-2.5 text-sm font-semibold ${
                currentAnswer.isCorrect
                  ? 'bg-emerald-50 text-emerald-900'
                  : 'bg-rose-50 text-rose-900'
              }`}
            >
              {currentAnswer.isCorrect ? (
                <>
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                  <span>Correct!</span>
                </>
              ) : (
                <>
                  <XCircle className="h-5 w-5 text-rose-600" aria-hidden="true" />
                  <span>
                    Incorrect — Correct answer:{' '}
                    <strong>{currentQuestion.choices[currentQuestion.answer]}</strong>
                  </span>
                </>
              )}
            </div>

            <SpeechButton
              key={currentQuestion.id}
              text={buildSpokenSentence(currentQuestion)}
              label="Listen"
            />
          </div>

          {currentQuestion.translation && (
            <div className="rounded-lg bg-slate-50 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Translation
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">
                {currentQuestion.translation}
              </p>
            </div>
          )}

          {currentQuestion.explanation && (
            <div className="rounded-lg bg-slate-50 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Explanation
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                {currentQuestion.explanation}
              </p>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleNext()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
            >
              {isLastQuestion ? 'View Results' : 'Next Question'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-5">
      {/* QuizHeader */}
      <div
        className={`rounded-xl border border-slate-200 bg-white p-4 ${
          hasPassage ? '' : 'mx-auto max-w-3xl'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-bold text-slate-900">{title}</span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
              {overallIndex + 1} / {totalQuestions}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-medium text-slate-700">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {formatDuration(elapsedMs)}
            </span>

            <button
              type="button"
              onClick={() => void handleToggleBookmark()}
              aria-pressed={isBookmarked}
              aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark question'}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                isBookmarked
                  ? 'border-amber-300 bg-amber-50 text-amber-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Bookmark
                className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-amber-500 text-amber-500' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">{isBookmarked ? 'Saved' : 'Bookmark'}</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmExit(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Exit
            </button>
          </div>
        </div>

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-slate-900 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {confirmExit && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
            <span>Exit this session? Abandoned sessions do not count toward set clear stats.</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleConfirmExit()}
                className="rounded-md bg-amber-700 px-3 py-1 font-semibold text-white hover:bg-amber-800"
              >
                Exit Session
              </button>
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="rounded-md border border-amber-300 bg-white px-3 py-1 font-medium text-amber-900 hover:bg-amber-100"
              >
                Continue
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 短文時は 1 ペイン、長文時は ResponsiveSplit で 2 ペイン化 */}
      <ResponsiveSplit
        key={currentUnit.unitId}
        hasPassage={hasPassage}
        hasEvidence={Boolean(currentAnswer) && currentQuestion.evidences.length > 0}
        passage={
          <PassagePane
            key={currentUnit.unitId}
            passages={currentUnit.passages}
            evidences={currentQuestion.evidences}
            showEvidence={Boolean(currentAnswer)}
          />
        }
        question={questionPane}
      />
    </div>
  );
}
