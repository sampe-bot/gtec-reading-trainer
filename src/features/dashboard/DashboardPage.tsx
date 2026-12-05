import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Bookmark,
  Database,
  Play,
  Shuffle,
  Tag,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  bookmarkRepository,
  questionRepository,
  studyLogRepository,
  studySessionRepository,
} from '@/db/repositories';
import { computeDashboardStats } from '@/features/dashboard/dashboardStats';
import { buildQuizPath } from '@/features/quiz/quizQuery';
import { useSettingsStore } from '@/stores/useSettingsStore';

export function DashboardPage() {
  const shuffleChoices = useSettingsStore((s) => s.shuffleChoices);
  const toggleShuffleChoices = useSettingsStore((s) => s.toggleShuffleChoices);

  const stats = useLiveQuery(async () => {
    const [questions, sessions, latestLogByQuestion, bookmarkIds] = await Promise.all([
      questionRepository.getAll(),
      studySessionRepository.getAllCompleted(),
      studyLogRepository.getLatestByQuestionMap(),
      bookmarkRepository.getAllIds(),
    ]);
    return computeDashboardStats({
      questions,
      sessions,
      latestLogByQuestion,
      bookmarkIds,
    });
  });

  if (stats === undefined) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading dashboard...
      </div>
    );
  }

  if (stats.totalQuestions === 0) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-700">
          <Database className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-slate-900">No Questions Imported Yet</h1>
        <p className="mt-2 text-sm text-slate-600">
          Import <code className="rounded bg-slate-100 px-1.5 py-0.5">questions.csv</code> (and{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5">passages.csv</code>) on the Data
          Sync page to start practicing.
        </p>
        <Link
          to="/data-sync"
          className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
        >
          Go to Data Sync
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h1 className="text-xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-600">
            Track mastery across sets and jump straight into targeted review.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={shuffleChoices}
          onClick={toggleShuffleChoices}
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
            shuffleChoices
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
          Shuffle Choices: {shuffleChoices ? 'ON' : 'OFF'}
        </button>
      </header>

      {/* ProgressOverview */}
      <section aria-label="Progress overview" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Overall Mastery</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{stats.masteryRate}%</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {stats.masteredCount} / {stats.totalQuestions} mastered
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Cleared Sets (95%+)</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">
            {stats.clearedSetCount}
            <span className="text-base font-medium text-slate-400"> / {stats.sets.length}</span>
          </p>
          <p className="mt-0.5 text-xs text-slate-500">95% accuracy to clear</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Completed Sessions</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{stats.completedSessionCount}</p>
          <p className="mt-0.5 text-xs text-slate-500">
            <Link to="/result" className="underline decoration-slate-300 hover:text-slate-900">
              View history
            </Link>
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Needs Review</p>
          <p className="mt-1 text-2xl font-bold text-rose-600">{stats.wrongCount}</p>
          <p className="mt-0.5 text-xs text-slate-500">{stats.bookmarkCount} bookmarked</p>
        </div>
      </section>

      {/* ReviewShortcutBar */}
      <section aria-label="Quick review" className="grid gap-3 sm:grid-cols-2">
        {stats.wrongCount > 0 ? (
          <Link
            to={buildQuizPath({ mode: 'review_wrong' })}
            className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3.5 transition-colors hover:border-rose-300 hover:bg-rose-50"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-100 text-rose-700">
                <AlertCircle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-semibold text-rose-950">Review Wrong Questions</p>
                <p className="text-xs text-rose-800">{stats.wrongCount} questions missed last time</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-rose-700" aria-hidden="true" />
          </Link>
        ) : (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5 opacity-60">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-700">Review Wrong Questions</p>
              <p className="text-xs text-slate-500">No missed questions right now</p>
            </div>
          </div>
        )}

        {stats.bookmarkCount > 0 ? (
          <Link
            to={buildQuizPath({ mode: 'bookmark' })}
            className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3.5 transition-colors hover:border-amber-300 hover:bg-amber-50"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                <Bookmark className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-semibold text-amber-950">Bookmarked Questions</p>
                <p className="text-xs text-amber-800">{stats.bookmarkCount} saved for review</p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-amber-700" aria-hidden="true" />
          </Link>
        ) : (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3.5 opacity-60">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
              <Bookmark className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-700">Bookmarked Questions</p>
              <p className="text-xs text-slate-500">Pin questions during practice to review here</p>
            </div>
          </div>
        )}
      </section>

      {/* SetCardGrid */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Practice Sets</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {stats.sets.map((setItem) => (
            <article
              key={setItem.setNo}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900">Set {setItem.setNo}</h3>
                  {setItem.isCleared && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                      <Award className="h-3.5 w-3.5" aria-hidden="true" />
                      Cleared
                    </span>
                  )}
                </div>

                <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-50 px-2.5 py-2">
                    <dt className="text-slate-500">Questions</dt>
                    <dd className="mt-0.5 font-bold text-slate-900">{setItem.questionCount}</dd>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-2.5 py-2">
                    <dt className="text-slate-500">Best</dt>
                    <dd className="mt-0.5 font-bold text-slate-900">
                      {setItem.bestAccuracy !== null ? `${setItem.bestAccuracy}%` : '—'}
                    </dd>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-2.5 py-2">
                    <dt className="text-slate-500">Clears</dt>
                    <dd className="mt-0.5 font-bold text-slate-900">{setItem.clearCount}</dd>
                  </div>
                </dl>
              </div>

              <Link
                to={buildQuizPath({ mode: 'set', setNo: setItem.setNo })}
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
              >
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                {setItem.attempts > 0 ? 'Practice Again' : 'Start Practice'}
              </Link>
            </article>
          ))}
        </div>
      </section>

      {/* Category quick filters */}
      {stats.categories.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-1.5">
            <Tag className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">Practice by Category</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {stats.categories.map((cat) => (
              <Link
                key={cat.name}
                to={buildQuizPath({ mode: 'category', category: cat.name })}
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50"
              >
                <span>{cat.name}</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                  {cat.questionCount}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
