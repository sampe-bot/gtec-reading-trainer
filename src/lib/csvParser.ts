import Papa from 'papaparse';
import { db } from '../db/database';
import { passageCsvRowSchema, questionCsvRowSchema } from '../schemas/csvSchema';
import type { Passage, Question } from '../types/domain';

export interface CsvImportResult {
  kind: 'questions' | 'passages';
  importedCount: number;
  errors: { rowNumber: number; message: string }[];
}

export async function importCsvFile(file: File): Promise<CsvImportResult> {
  const parsed = await new Promise<Papa.ParseResult<Record<string, string>>>(
    (resolve, reject) => {
      Papa.parse<Record<string, string>>(file, {
        header: true,
        skipEmptyLines: 'greedy',
        complete: resolve,
        error: reject,
      });
    }
  );

  const fields = parsed.meta.fields ?? [];
  const errors: { rowNumber: number; message: string }[] = [];

  if (fields.includes('choice_a') && fields.includes('question')) {
    const validRows: Question[] = [];
    parsed.data.forEach((raw, idx) => {
      const result = questionCsvRowSchema.safeParse(raw);
      if (result.success) {
        validRows.push(result.data);
      } else {
        const msg = result.error.issues
          .map((i) => `${i.path.join('.')}: ${i.message}`)
          .join(', ');
        errors.push({ rowNumber: idx + 2, message: msg });
      }
    });

    if (validRows.length > 0) {
      await db.questions.bulkPut(validRows);
    }
    return { kind: 'questions', importedCount: validRows.length, errors };
  }

  if (fields.includes('passage_id') && fields.includes('content')) {
    const validRows: Passage[] = [];
    parsed.data.forEach((raw, idx) => {
      const result = passageCsvRowSchema.safeParse(raw);
      if (result.success) {
        validRows.push(result.data);
      } else {
        const msg = result.error.issues
          .map((i) => `${i.path.join('.')}: ${i.message}`)
          .join(', ');
        errors.push({ rowNumber: idx + 2, message: msg });
      }
    });

    if (validRows.length > 0) {
      await db.passages.bulkPut(validRows);
    }
    return { kind: 'passages', importedCount: validRows.length, errors };
  }

  throw new Error(
    'CSVのヘッダーを判別できませんでした。questions または passages の形式か確認してください。'
  );
}
