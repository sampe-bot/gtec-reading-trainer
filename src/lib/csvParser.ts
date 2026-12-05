import Papa from 'papaparse';
import type { z } from 'zod';
import {
  passageCsvRowSchema,
  questionCsvRowSchema,
  REQUIRED_PASSAGE_HEADERS,
  REQUIRED_QUESTION_HEADERS,
} from '../schemas/csvSchema';
import type { Passage, Question } from '../types/domain';

export type CsvKind = 'questions' | 'passages';

export interface CsvValidationError {
  /** 0: ファイル全体 / 1: ヘッダー行 / 2〜: スプレッドシート上の行番号 */
  rowNumber: number;
  recordId?: string;
  field?: string;
  message: string;
}

export type CsvParseResult =
  | { kind: 'questions'; rows: Question[]; errors: CsvValidationError[] }
  | { kind: 'passages'; rows: Passage[]; errors: CsvValidationError[] }
  | { kind: 'unknown'; rows: []; errors: CsvValidationError[] };

type RawRow = Record<string, string | undefined>;

interface KindConfig<T> {
  schema: z.ZodType<T>;
  requiredHeaders: readonly string[];
  idColumn: string;
}

const QUESTION_CONFIG: KindConfig<Question> = {
  schema: questionCsvRowSchema,
  requiredHeaders: REQUIRED_QUESTION_HEADERS,
  idColumn: 'id',
};

const PASSAGE_CONFIG: KindConfig<Passage> = {
  schema: passageCsvRowSchema,
  requiredHeaders: REQUIRED_PASSAGE_HEADERS,
  idColumn: 'passage_id',
};

function detectCsvKind(fields: readonly string[]): CsvKind | null {
  if (fields.includes('choice_a') || fields.includes('answer')) return 'questions';
  if (fields.includes('passage_id') || fields.includes('doc_type')) return 'passages';
  return null;
}

function isEmptyRow(raw: RawRow): boolean {
  return Object.values(raw).every((v) => v == null || v.trim() === '');
}

function formatPapaError(err: Papa.ParseError): string {
  switch (err.code) {
    case 'MissingQuotes':
      return 'ダブルクォート(")が閉じられていません。この行以降が1つのセルとして読み込まれています';
    case 'InvalidQuotes':
      return 'ダブルクォート(")の位置が不正です。セル内の " は "" と2つ重ねてください';
    case 'TooFewFields':
      return '列数がヘッダーより少なくなっています（区切りのカンマ漏れを確認してください）';
    case 'TooManyFields':
      return '列数がヘッダーより多くなっています（カンマを含む値は " で囲ってください）';
    default:
      return `CSV構文エラー (${err.code}): ${err.message}`;
  }
}

/**
 * PapaParse のエラー行番号を data 配列のインデックスに変換する。
 * - Quotes 系はヘッダー行込みで数えるため -1 する（実測で確認済み）
 * - FieldMismatch 系は data のインデックスそのもの
 */
function toDataIndex(err: Papa.ParseError): number | undefined {
  if (err.row === undefined) return undefined;
  return err.type === 'Quotes' ? err.row - 1 : err.row;
}

function validateRows<T>(
  data: RawRow[],
  config: KindConfig<T>,
  skipIndices: ReadonlySet<number>,
  errors: CsvValidationError[]
): T[] {
  const rows: T[] = [];
  const firstSeenRow = new Map<string, number>();

  data.forEach((raw, idx) => {
    if (skipIndices.has(idx)) return;

    const rowNumber = idx + 2; // ヘッダー = 1行目
    const recordId = raw[config.idColumn]?.trim() || undefined;

    // ID重複は Zod 検証の成否に関係なく調べる（1回目の行が不正でも見逃さない）
    if (recordId) {
      const prev = firstSeenRow.get(recordId);
      if (prev !== undefined) {
        errors.push({
          rowNumber,
          recordId,
          field: config.idColumn,
          message: `${config.idColumn} "${recordId}" が ${prev} 行目と重複しています`,
        });
        return;
      }
      firstSeenRow.set(recordId, rowNumber);
    }

    const result = config.schema.safeParse(raw);
    if (!result.success) {
      for (const issue of result.error.issues) {
        errors.push({
          rowNumber,
          recordId,
          field: issue.path.map(String).join('.') || undefined,
          message: issue.message,
        });
      }
      return;
    }
    rows.push(result.data);
  });

  return rows;
}

function sortErrors(errors: CsvValidationError[]): CsvValidationError[] {
  return [...errors].sort((a, b) => a.rowNumber - b.rowNumber);
}

export function parseCsvText(csvText: string): CsvParseResult {
  const text = csvText.replace(/^\uFEFF/, ''); // UTF-8 BOM 除去

  if (text.includes('\uFFFD')) {
    return {
      kind: 'unknown',
      rows: [],
      errors: [{
        rowNumber: 0,
        message: '文字化けを検出しました。CSV を UTF-8 形式で保存し直してください（Excel の場合は「CSV UTF-8」を選択）',
      }],
    };
  }

  const parsed = Papa.parse<RawRow>(text, {
    header: true,
    skipEmptyLines: false, // 行番号を保つため空行も残し、後で自前でスキップ
    transformHeader: (h) => h.trim().toLowerCase(),
  });

  const fields = parsed.meta.fields ?? [];
  const kind = detectCsvKind(fields);

  if (!kind) {
    return {
      kind: 'unknown',
      rows: [],
      errors: [{
        rowNumber: 1,
        message: 'CSVの種類を判別できませんでした。questions（choice_a, answer 列）または passages（passage_id, doc_type 列）のヘッダーを確認してください',
      }],
    };
  }

  const config = kind === 'questions' ? QUESTION_CONFIG : PASSAGE_CONFIG;

  // 1. 必須ヘッダー検証
  const missing = config.requiredHeaders.filter((h) => !fields.includes(h));
  if (missing.length > 0) {
    return {
      kind,
      rows: [],
      errors: [{ rowNumber: 1, message: `必須列が不足しています: ${missing.join(', ')}` }],
    };
  }

  // 2. 空行の特定
  const skipIndices = new Set<number>();
  parsed.data.forEach((raw, idx) => {
    if (isEmptyRow(raw)) skipIndices.add(idx);
  });

  // 3. PapaParse の構文エラー（空行が原因のものは除外、同じ行は1件にまとめる）
  const errors: CsvValidationError[] = [];
  const syntaxErrorIndices = new Set<number>();
  for (const err of parsed.errors) {
    const dataIdx = toDataIndex(err);
    if (dataIdx !== undefined && (skipIndices.has(dataIdx) || syntaxErrorIndices.has(dataIdx))) {
      continue;
    }
    if (dataIdx !== undefined) syntaxErrorIndices.add(dataIdx);
    errors.push({
      rowNumber: dataIdx !== undefined ? dataIdx + 2 : 0,
      message: formatPapaError(err),
    });
  }
  // 構文エラーの行は列がずれているので Zod 検証しない（二重のエラーを防ぐ）
  syntaxErrorIndices.forEach((i) => skipIndices.add(i));

  // 4. 行ごとの Zod 検証と ID 重複チェック
  if (kind === 'questions') {
    const rows = validateRows(parsed.data, QUESTION_CONFIG, skipIndices, errors);
    return { kind, rows, errors: sortErrors(errors) };
  }
  const rows = validateRows(parsed.data, PASSAGE_CONFIG, skipIndices, errors);
  return { kind, rows, errors: sortErrors(errors) };
}

export async function parseCsvFile(file: File): Promise<CsvParseResult> {
  return parseCsvText(await file.text());
}