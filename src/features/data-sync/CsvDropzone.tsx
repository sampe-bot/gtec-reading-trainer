import { FileSpreadsheet, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';

interface CsvDropzoneProps {
  disabled?: boolean;
  onFilesSelected: (files: File[]) => void;
}

export function CsvDropzone({ disabled = false, onFilesSelected }: CsvDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || disabled) return;
    const files = Array.from(fileList);
    onFilesSelected(files);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    handleFiles(event.dataTransfer.files);
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    handleFiles(event.target.files);
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
        disabled
          ? 'cursor-not-allowed border-slate-200 bg-slate-100 opacity-60'
          : isDragging
            ? 'border-slate-900 bg-slate-100'
            : 'border-slate-300 bg-white hover:border-slate-400'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        multiple
        disabled={disabled}
        onChange={handleChange}
        className="sr-only"
        aria-label="Select CSV files"
      />

      <div className="mx-auto flex max-w-md flex-col items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-700">
          {isDragging ? (
            <Upload className="h-5 w-5" aria-hidden="true" />
          ) : (
            <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
          )}
        </div>

        <div className="space-y-1">
          <p className="text-sm font-semibold text-slate-900">
            Drop CSV files here, or browse from your device
          </p>
          <p className="text-xs text-slate-500">
            Supports <code className="rounded bg-slate-100 px-1 py-0.5">questions.csv</code> and{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5">passages.csv</code> (auto-detected by
            headers). You can drop both files at once.
          </p>
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          {disabled ? 'Importing...' : 'Choose CSV Files'}
        </button>
      </div>
    </div>
  );
}
