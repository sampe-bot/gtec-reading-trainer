import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '@/db/database';
import { BackupControls } from '@/features/data-sync/BackupControls';
import { CsvDropzone } from '@/features/data-sync/CsvDropzone';
import { importCsvFiles, type CsvFileImportReport } from '@/features/data-sync/importCsv';
import { ImportValidationReport } from '@/features/data-sync/ImportValidationReport';

export function DataSyncPage() {
  const [isImporting, setIsImporting] = useState(false);
  const [reports, setReports] = useState<CsvFileImportReport[]>([]);
  const [importError, setImportError] = useState<string | null>(null);

  const counts = useLiveQuery(async () => {
    const [questions, passages, studySessions, studyLogs, bookmarks] = await Promise.all([
      db.questions.count(),
      db.passages.count(),
      db.studySessions.count(),
      db.studyLogs.count(),
      db.bookmarks.count(),
    ]);
    return { questions, passages, studySessions, studyLogs, bookmarks };
  });

  const handleFilesSelected = async (files: File[]) => {
    setIsImporting(true);
    setImportError(null);
    try {
      const nextReports = await importCsvFiles(files);
      setReports(nextReports);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Unexpected error while importing.');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-xl font-bold text-slate-900">Data Sync</h1>
        <p className="text-sm text-slate-600">
          Import questions and passages from CSV, or export and restore a full JSON backup.
        </p>
      </header>

      <section aria-label="Local database summary" className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: 'Questions', value: counts?.questions },
          { label: 'Passages', value: counts?.passages },
          { label: 'Sessions', value: counts?.studySessions },
          { label: 'Answer Logs', value: counts?.studyLogs },
          { label: 'Bookmarks', value: counts?.bookmarks },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
            <p className="text-xs font-medium text-slate-500">{item.label}</p>
            <p className="mt-1 text-xl font-bold text-slate-900">
              {item.value !== undefined ? item.value.toLocaleString() : '—'}
            </p>
          </div>
        ))}
      </section>

      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900">Import CSV</h2>
          <p className="text-xs text-slate-600">
            Existing study history and bookmarks are preserved when re-importing updated CSV files.
          </p>
        </div>

        <CsvDropzone disabled={isImporting} onFilesSelected={(files) => void handleFilesSelected(files)} />

        {importError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
            {importError}
          </div>
        )}

        <ImportValidationReport reports={reports} />
      </section>

      <section>
        <BackupControls />
      </section>
    </div>
  );
}
