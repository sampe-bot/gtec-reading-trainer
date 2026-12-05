import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import type { CsvFileImportReport } from '@/features/data-sync/importCsv';

interface ImportValidationReportProps {
  reports: CsvFileImportReport[];
}

function formatRowLabel(rowNumber: number): string {
  if (rowNumber === 0) return 'File';
  if (rowNumber === 1) return 'Header';
  return `Row ${rowNumber}`;
}

export function ImportValidationReport({ reports }: ImportValidationReportProps) {
  if (reports.length === 0) return null;

  return (
    <div className="space-y-4">
      {reports.map((report, index) => {
        const { fileName, outcome } = report;

        if (outcome.status === 'saved') {
          return (
            <div
              key={`${fileName}-${index}`}
              className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                  <span className="text-sm font-semibold text-slate-900">{fileName}</span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                    {outcome.kind}
                  </span>
                </div>
                <span className="text-xs font-medium text-emerald-800">Saved</span>
              </div>

              <dl className="mt-3 grid grid-cols-3 gap-2 text-center sm:max-w-sm">
                <div className="rounded-lg bg-white/80 px-3 py-2">
                  <dt className="text-xs text-slate-500">Total</dt>
                  <dd className="text-base font-bold text-slate-900">{outcome.summary.total}</dd>
                </div>
                <div className="rounded-lg bg-white/80 px-3 py-2">
                  <dt className="text-xs text-slate-500">Inserted</dt>
                  <dd className="text-base font-bold text-emerald-700">
                    {outcome.summary.inserted}
                  </dd>
                </div>
                <div className="rounded-lg bg-white/80 px-3 py-2">
                  <dt className="text-xs text-slate-500">Updated</dt>
                  <dd className="text-base font-bold text-sky-700">{outcome.summary.updated}</dd>
                </div>
              </dl>

              {outcome.warnings.length > 0 && (
                <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                    <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                    Warnings
                  </div>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-amber-900">
                    {outcome.warnings.map((warning, wIdx) => (
                      <li key={wIdx}>{warning}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        }

        return (
          <div
            key={`${fileName}-${index}`}
            className="rounded-xl border border-rose-200 bg-rose-50/70 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <XCircle className="h-5 w-5 text-rose-600" aria-hidden="true" />
                <span className="text-sm font-semibold text-slate-900">{fileName}</span>
                {outcome.kind !== 'unknown' && (
                  <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-800">
                    {outcome.kind}
                  </span>
                )}
              </div>
              <span className="text-xs font-medium text-rose-800">
                Rejected ({outcome.errors.length} {outcome.errors.length === 1 ? 'error' : 'errors'})
              </span>
            </div>

            <p className="mt-1.5 text-xs text-rose-900">
              No records from this file were saved. Fix the rows below in your spreadsheet and
              re-import.
            </p>

            <div className="mt-3 overflow-x-auto rounded-lg border border-rose-200 bg-white">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="whitespace-nowrap px-3 py-2 font-semibold">Row</th>
                    <th className="whitespace-nowrap px-3 py-2 font-semibold">ID</th>
                    <th className="whitespace-nowrap px-3 py-2 font-semibold">Column</th>
                    <th className="px-3 py-2 font-semibold">Message</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {outcome.errors.map((err, eIdx) => (
                    <tr key={eIdx}>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-rose-700">
                        {formatRowLabel(err.rowNumber)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-slate-600">
                        {err.recordId ?? '-'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-slate-600">
                        {err.field ?? '-'}
                      </td>
                      <td className="px-3 py-2">{err.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
}
