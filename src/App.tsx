import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { DataSyncPage } from '@/features/data-sync/DataSyncPage';
import { QuizSessionPage } from '@/features/quiz/QuizSessionPage';
import { ResultPage } from '@/features/result/ResultPage';

function App() {
  return (
    <HashRouter>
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
    </HashRouter>
  );
}

export default App;
