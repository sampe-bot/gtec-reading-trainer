import { RefreshCw, WifiOff, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export function PwaUpdateBanner() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!offlineReady && !needRefresh) {
    return null;
  }

  const handleClose = () => {
    setOfflineReady(false);
    setNeedRefresh(false);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-16 right-4 left-4 z-30 mx-auto max-w-md rounded-xl border border-slate-200 bg-slate-900 p-3.5 text-white shadow-lg sm:bottom-5 sm:left-auto"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs">
          {needRefresh ? (
            <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
          ) : (
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          )}
          <div className="space-y-2">
            <p className="font-medium leading-relaxed">
              {needRefresh
                ? 'A new version is available. Reload to apply the update.'
                : 'App is cached and ready to work offline.'}
            </p>
            {needRefresh && (
              <button
                type="button"
                onClick={() => void updateServiceWorker(true)}
                className="rounded-lg bg-sky-500 px-3 py-1 font-semibold text-slate-950 transition-colors hover:bg-sky-400"
              >
                Reload Now
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleClose}
          aria-label="Dismiss notification"
          className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
