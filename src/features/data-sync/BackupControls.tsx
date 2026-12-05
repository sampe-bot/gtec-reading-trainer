import {
  AlertTriangle,
  CheckCircle2,
  Download,
  HardDrive,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  createBackupPayload,
  formatBackupFilename,
  parseBackupJson,
  restoreBackupPayload,
  type BackupCounts,
  type BackupPayload,
} from '@/features/data-sync/backup';
import {
  getStoragePersistenceStatus,
  requestPersistentStorage,
  type StoragePersistenceStatus,
} from '@/lib/storagePersistence';

interface PendingRestore {
  fileName: string;
  payload: BackupPayload;
  counts: BackupCounts;
}

type FeedbackState =
  | { kind: 'success'; message: string }
  | { kind: 'error'; message: string }
  | null;

export function BackupControls() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [persistence, setPersistence] = useState<StoragePersistenceStatus>('unsupported');

  useEffect(() => {
    let active = true;
    void getStoragePersistenceStatus().then((status) => {
      if (active) setPersistence(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleExport = async () => {
    setIsExporting(true);
    setFeedback(null);
    try {
      const payload = await createBackupPayload();
      const json = JSON.stringify(payload, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = formatBackupFilename();
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setFeedback({
        kind: 'success',
        message: `Exported backup (${payload.data.questions.length} questions, ${payload.data.passages.length} passages, ${payload.data.studyLogs.length} answer logs).`,
      });
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Failed to export backup.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleSelectBackupFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (!file) return;

    setFeedback(null);
    setPendingRestore(null);

    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      if (!parsed.ok) {
        setFeedback({ kind: 'error', message: parsed.error });
        return;
      }
      setPendingRestore({
        fileName: file.name,
        payload: parsed.payload,
        counts: parsed.counts,
      });
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Failed to read backup file.',
      });
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    setIsRestoring(true);
    setFeedback(null);
    try {
      const counts = await restoreBackupPayload(pendingRestore.payload);
      setPendingRestore(null);
      setFeedback({
        kind: 'success',
        message: `Restored backup (${counts.questions} questions, ${counts.passages} passages, ${counts.studySessions} sessions, ${counts.studyLogs} answer logs, ${counts.bookmarks} bookmarks).`,
      });
    } catch (error) {
      setFeedback({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Failed to restore backup.',
      });
    } finally {
      setIsRestoring(false);
    }
  };

  const handleRequestPersistence = async () => {
    const nextStatus = await requestPersistentStorage();
    setPersistence(nextStatus);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">JSON Backup & Restore</h2>
            <p className="text-xs text-slate-600">
              Export all local questions, passages, study logs, sessions, and bookmarks into a
              single JSON file, or restore a previous snapshot.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isExporting || isRestoring}
              onClick={() => void handleExport()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {isExporting ? 'Exporting...' : 'Export JSON'}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleSelectBackupFile(e)}
              className="sr-only"
              aria-label="Select JSON backup file"
            />
            <button
              type="button"
              disabled={isExporting || isRestoring}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Restore JSON
            </button>
          </div>
        </div>

        {pendingRestore && (
          <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
              <div className="flex-1 space-y-2">
                <p className="text-sm font-semibold text-amber-950">
                  Replace all local data with "{pendingRestore.fileName}"?
                </p>
                <p className="text-xs text-amber-900">
                  Exported at {new Date(pendingRestore.payload.exportedAt).toLocaleString()}. This
                  will overwrite all existing questions, passages, history, and bookmarks on this
                  device.
                </p>
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-amber-950">
                  <li>Questions: {pendingRestore.counts.questions}</li>
                  <li>Passages: {pendingRestore.counts.passages}</li>
                  <li>Sessions: {pendingRestore.counts.studySessions}</li>
                  <li>Logs: {pendingRestore.counts.studyLogs}</li>
                  <li>Bookmarks: {pendingRestore.counts.bookmarks}</li>
                </ul>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isRestoring}
                    onClick={() => void handleConfirmRestore()}
                    className="rounded-lg bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-amber-800 disabled:opacity-50"
                  >
                    {isRestoring ? 'Restoring...' : 'Confirm Full Replace'}
                  </button>
                  <button
                    type="button"
                    disabled={isRestoring}
                    onClick={() => setPendingRestore(null)}
                    className="rounded-lg border border-amber-300 bg-white px-3.5 py-1.5 text-xs font-medium text-amber-950 hover:bg-amber-100 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {feedback && (
          <div
            className={`mt-4 flex items-start gap-2 rounded-lg border p-3 text-xs ${
              feedback.kind === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            {feedback.kind === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            {persistence === 'granted' ? (
              <ShieldCheck className="mt-0.5 h-5 w-5 text-emerald-600" aria-hidden="true" />
            ) : (
              <HardDrive className="mt-0.5 h-5 w-5 text-slate-500" aria-hidden="true" />
            )}
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900">Persistent Browser Storage</h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    persistence === 'granted'
                      ? 'bg-emerald-100 text-emerald-800'
                      : persistence === 'denied'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {persistence === 'granted'
                    ? 'Protected'
                    : persistence === 'denied'
                      ? 'Not Protected'
                      : 'Unsupported'}
                </span>
              </div>
              <p className="text-xs text-slate-600">
                Helps prevent browsers (especially mobile Safari) from evicting local study history.
                Adding this app to your Home Screen also improves persistence.
              </p>
            </div>
          </div>

          {persistence === 'denied' && (
            <button
              type="button"
              onClick={() => void handleRequestPersistence()}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              Request Protection
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
