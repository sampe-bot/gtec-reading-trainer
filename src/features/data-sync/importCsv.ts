import { passageRepository, questionRepository, type UpsertSummary } from '@/db/repositories';
import { parseCsvFile, type CsvParseResult, type CsvValidationError } from '@/lib/csvParser';

export type CsvImportOutcome =
  | {
      status: 'rejected'; // エラーが1件でもあれば何も保存しない（All-or-Nothing）
      kind: CsvParseResult['kind'];
      errors: CsvValidationError[];
    }
  | {
      status: 'saved';
      kind: 'questions' | 'passages';
      summary: UpsertSummary;
      warnings: string[];
    };

export interface CsvFileImportReport {
  fileName: string;
  outcome: CsvImportOutcome;
}

async function saveParsedCsv(parsed: CsvParseResult): Promise<CsvImportOutcome> {
  if (parsed.kind === 'unknown' || parsed.errors.length > 0) {
    return { status: 'rejected', kind: parsed.kind, errors: parsed.errors };
  }

  if (parsed.kind === 'questions') {
    const missing = await questionRepository.findMissingPassageIds(parsed.rows);
    const summary = await questionRepository.upsertMany(parsed.rows);
    const warnings =
      missing.length > 0
        ? [`未登録の passage_id を参照しています（passages.csv も取り込んでください）: ${missing.join(', ')}`]
        : [];
    return { status: 'saved', kind: 'questions', summary, warnings };
  }

  const summary = await passageRepository.upsertMany(parsed.rows);
  return { status: 'saved', kind: 'passages', summary, warnings: [] };
}

export async function importCsv(file: File): Promise<CsvImportOutcome> {
  const parsed = await parseCsvFile(file);
  return saveParsedCsv(parsed);
}

/**
 * 複数CSVをまとめて取り込む。
 * passages.csv を questions.csv より先に保存し、同時ドロップ時の未参照警告を防ぐ。
 */
export async function importCsvFiles(files: readonly File[]): Promise<CsvFileImportReport[]> {
  const parsedEntries = await Promise.all(
    files.map(async (file) => ({
      fileName: file.name,
      parsed: await parseCsvFile(file),
    }))
  );

  const kindOrder: Record<CsvParseResult['kind'], number> = {
    passages: 0,
    questions: 1,
    unknown: 2,
  };

  parsedEntries.sort((a, b) => kindOrder[a.parsed.kind] - kindOrder[b.parsed.kind]);

  const reports: CsvFileImportReport[] = [];
  for (const entry of parsedEntries) {
    const outcome = await saveParsedCsv(entry.parsed);
    reports.push({ fileName: entry.fileName, outcome });
  }
  return reports;
}