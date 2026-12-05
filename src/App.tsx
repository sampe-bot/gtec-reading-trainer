import { lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';

const DashboardPage = lazy(() =>
  import('@/features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const QuizSessionPage = lazy(() =>
  import('@/features/quiz/QuizSessionPage').then((m) => ({ default: m.QuizSessionPage }))
);
const ResultPage = lazy(() =>
  import('@/features/result/ResultPage').then((m) => ({ default: m.ResultPage }))
);
const DataSyncPage = lazy(() =>
  import('@/features/data-sync/DataSyncPage').then((m) => ({ default: m.DataSyncPage }))
);

function RouteFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500"
    >
      Loading...
    </div>
  );
}

function App() {
  return (
    <HashRouter>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<DashboardPage />} />
            <Route path="quiz" element={<QuizSessionPage />} />
            <Route path="result" element={<ResultPage />} />
            <Route path="result/:sessionId" element={<ResultPage />} />
            <Route path="data-sync" element={<DataSyncPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Suspense>
    </HashRouter>
  );
}

export default App;
