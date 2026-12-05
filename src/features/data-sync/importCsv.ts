import { passageRepository, questionRepository, type UpsertSummary } from '../../db/repositories';
import { parseCsvFile, type CsvParseResult, type CsvValidationError } from '../../lib/csvParser';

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

export async function importCsv(file: File): Promise<CsvImportOutcome> {
  const parsed = await parseCsvFile(file);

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