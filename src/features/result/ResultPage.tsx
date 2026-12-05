import { useLiveQuery } from 'dexie-react-hooks';
import {
  Award,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Home,
  RotateCcw,
  Trophy,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  bookmarkRepository,
  isSessionCleared,
  questionRepository,
  studyLogRepository,
  studySessionRepository,
} from '@/db/repositories';
import { buildQuizPath } from '@/features/quiz/quizQuery';
import { formatAccuracy, formatDuration } from '@/lib/format';
import type { StudySession } from '@/types/domain';

function formatSessionTitle(session: StudySession): string {
  switch (session.mode) {
    case 'set':
      return session.setNo !== undefined ? `Set ${session.setNo}` : 'Practice Set';
    case 'review_wrong':
      return 'Review Wrong Questions';
    case 'bookmark':
      return 'Bookmarked Questions';
    case 'category':
      return session.category ? `Category: ${session.category}` : 'Category Practice';
  }
}

function RecentSessionsList() {
  const sessions = useLiveQuery(() => studySessionRepository.getAllCompleted());

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <h1 className="text-xl font-bold text-slate-900">Results</h1>
        <p className="text-sm text-slate-600">
          Review your completed practice sessions and track your progress.
        </p>
      </header>

      {sessions === undefined ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          Loading sessions...
        </div>
      ) : sessions.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
          <Trophy className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-slate-800">No completed sessions yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Finish a practice set to see your score breakdown here.
          </p>
          <Link
            to="/"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Go to Dashboard
          </Link>
        </div>
      ) : (
        <div className="space-y-2.5">
          {sessions.map((session) => {
            const accuracy = formatAccuracy(session.correctCount, session.totalQuestions);
            const cleared = isSessionCleared(session);
            return (
              <Link
                key={session.sessionId}
                to={`/result/${session.sessionId}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5 transition-colors hover:border-slate-400"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {formatSessionTitle(session)}
                    </span>
                    {cleared && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                        <Award className="h-3 w-3" aria-hidden="true" />
                        Cleared
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {session.completedAt
                      ? new Date(session.completedAt).toLocaleString()
                      : new Date(session.startedAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-4 text-right">
                  <div>
                    <p className="text-base font-bold text-slate-900">{accuracy}%</p>
                    <p className="text-xs text-slate-500">
                      {session.correctCount} / {session.totalQuestions}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-500">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {formatDuration(session.elapsedMs)}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ResultPage() {
  const { sessionId } = useParams();
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  const detail = useLiveQuery(async () => {
    if (!sessionId) return null;
    const session = await studySessionRepository.getById(sessionId);
    if (!session) return { notFound: true as const };

    const [logs, bookmarkIds] = await Promise.all([
      studyLogRepository.getBySessionId(sessionId),
      bookmarkRepository.getAllIds(),
    ]);
    const questions = await questionRepository.getByIds(logs.map((l) => l.questionId));
    const questionMap = new Map(questions.map((q) => [q.id, q]));

    return {
      notFound: false as const,
      session,
      logs,
      questionMap,
      bookmarkIds,
    };
  }, [sessionId]);

  if (!sessionId) {
    return <RecentSessionsList />;
  }

  if (detail === undefined) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading session results...
      </div>
    );
  }

  if (detail === null || detail.notFound) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center">
        <p className="text-sm font-semibold text-slate-900">Session not found</p>
        <p className="mt-1 text-xs text-slate-600">
          This session may have been cleared or belongs to another device.
        </p>
        <Link
          to="/result"
          className="mt-4 inline-flex rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          View All Results
        </Link>
      </div>
    );
  }

  const { session, logs, questionMap, bookmarkIds } = detail;
  const accuracy = formatAccuracy(session.correctCount, session.totalQuestions);
  const cleared = isSessionCleared(session);
  const wrongQuestionIds = [
    ...new Set(logs.filter((l) => !l.isCorrect).map((l) => l.questionId)),
  ];

  const toggleExpand = (questionId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(questionId)) {
        next.delete(questionId);
      } else {
        next.add(questionId);
      }
      return next;
    });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* ScoreHeroCard */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {formatSessionTitle(session)}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Session Summary</h1>
            <p className="mt-0.5 text-xs text-slate-500">
              {session.completedAt
                ? new Date(session.completedAt).toLocaleString()
                : new Date(session.startedAt).toLocaleString()}
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              cleared
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            <Award className="h-4 w-4" aria-hidden="true" />
            {cleared ? 'Cleared (95%+)' : 'Target: 95%'}
          </span>
        </div>

        <dl className="mt-5 grid grid-cols-3 gap-3">
          <div className="rounded-xl bg-slate-50 px-4 py-3 text-center">
            <dt className="text-xs font-medium text-slate-500">Accuracy</dt>
            <dd
              className={`mt-1 text-2xl font-bold ${
                cleared ? 'text-emerald-700' : 'text-slate-900'
              }`}
            >
              {accuracy}%
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 px-4 py-3 text-center">
            <dt className="text-xs font-medium text-slate-500">Score</dt>
            <dd className="mt-1 text-2xl font-bold text-slate-900">
              {session.correctCount}
              <span className="text-base font-medium text-slate-500">
                {' '}
                / {session.totalQuestions}
              </span>
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 px-4 py-3 text-center">
            <dt className="text-xs font-medium text-slate-500">Time</dt>
            <dd className="mt-1 font-mono text-2xl font-bold text-slate-900">
              {formatDuration(session.elapsedMs)}
            </dd>
          </div>
        </dl>

        {/* RetryActionBar */}
        <div className="mt-5 flex flex-wrap gap-2.5 border-t border-slate-100 pt-4">
          {wrongQuestionIds.length > 0 && (
            <Link
              to={buildQuizPath({ mode: 'review_wrong', questionIds: wrongQuestionIds })}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Retry Wrong ({wrongQuestionIds.length})
            </Link>
          )}

          {session.mode === 'set' && session.setNo !== undefined && (
            <Link
              to={buildQuizPath({ mode: 'set', setNo: session.setNo })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Retry Set {session.setNo}
            </Link>
          )}

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            Dashboard
          </Link>
        </div>
      </section>

      {/* QuestionReviewList */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          Question Review ({logs.length})
        </h2>

        {logs.map((log, idx) => {
          const question = questionMap.get(log.questionId);
          const isExpanded = expandedIds.has(log.questionId);
          const bookmarked = bookmarkIds.has(log.questionId);
          const selectedText = question ? question.choices[log.selectedKey] : log.selectedKey;
          const correctText = question ? question.choices[question.answer] : '-';

          return (
            <article
              key={log.id ?? `${log.questionId}-${idx}`}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  {log.isCorrect ? (
                    <CheckCircle2
                      className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
                      aria-hidden="true"
                    />
                  ) : (
                    <XCircle
                      className="mt-0.5 h-5 w-5 shrink-0 text-rose-600"
                      aria-hidden="true"
                    />
                  )}
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-slate-800">
                        {log.questionId}
                      </span>
                      {question && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
                          {question.category}
                        </span>
                      )}
                      <span className="font-mono text-slate-400">
                        {formatDuration(log.elapsedMs)}
                      </span>
                    </div>

                    {question && (
                      <p className="text-sm font-medium text-slate-900">{question.question}</p>
                    )}

                    <div className="flex flex-wrap gap-x-4 gap-y-1 pt-0.5 text-xs">
                      <span className={log.isCorrect ? 'text-emerald-700' : 'text-rose-700'}>
                        Your answer: <strong>{selectedText}</strong>
                      </span>
                      {!log.isCorrect && (
                        <span className="text-emerald-700">
                          Correct: <strong>{correctText}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void bookmarkRepository.toggle(log.questionId)}
                    aria-pressed={bookmarked}
                    aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark question'}
                    className={`rounded-lg border p-1.5 transition-colors ${
                      bookmarked
                        ? 'border-amber-300 bg-amber-50 text-amber-700'
                        : 'border-slate-200 text-slate-400 hover:bg-slate-50 hover:text-slate-600'
                    }`}
                  >
                    <Bookmark
                      className={`h-4 w-4 ${bookmarked ? 'fill-amber-500 text-amber-500' : ''}`}
                      aria-hidden="true"
                    />
                  </button>

                  {question && (question.translation || question.explanation) && (
                    <button
                      type="button"
                      onClick={() => toggleExpand(log.questionId)}
                      aria-expanded={isExpanded}
                      aria-label={isExpanded ? 'Hide explanation' : 'Show explanation'}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-700"
                    >
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              {isExpanded && question && (
                <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-700">
                  {question.translation && (
                    <div>
                      <p className="font-semibold text-slate-500">Translation</p>
                      <p className="mt-0.5 whitespace-pre-wrap">{question.translation}</p>
                    </div>
                  )}
                  {question.explanation && (
                    <div>
                      <p className="font-semibold text-slate-500">Explanation</p>
                      <p className="mt-0.5 whitespace-pre-wrap leading-relaxed">
                        {question.explanation}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
