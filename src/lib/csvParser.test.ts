import { describe, expect, it } from 'vitest';
import samplePassagesCsv from '../../fixtures/passages.sample.csv?raw';
import sampleQuestionsCsv from '../../fixtures/questions.sample.csv?raw';
import { parseCsvText } from '@/lib/csvParser';
import { parseEvidences, parsePassageIds } from '@/schemas/csvSchema';

const QUESTION_HEADER =
  'id,set_no,q_no,type,category,passage_ids,question,choice_a,choice_b,choice_c,choice_d,answer,translation,explanation,evidence';

const PASSAGE_HEADER = 'passage_id,doc_type,title,content,translation';

describe('parseCsvText (questions)', () => {
  it('短文穴埋め・長文設問を正規化してパースでき、BOMやセル内改行も処理できる', () => {
    const csv = [
      `\uFEFF ${QUESTION_HEADER.toUpperCase()} `,
      'S01-Q01,1,1,SINGLE_BLANK,品詞,,Please ____ the report by Friday.,submit,submitting,submitted,submission,a,金曜日までに報告書を提出してください。,助動詞の後には原形を置きます。,',
      'S01-Q02,1,2,multi_passage,詳細一致,"P001, P002","Line 1\nLine 2, with comma",Opt A,Opt B,Opt C,Opt D,C,訳文,"1行目\n2行目","P001::first quote || P002::second quote"',
    ].join('\n');

    const result = parseCsvText(csv);

    expect(result.kind).toBe('questions');
    expect(result.errors).toEqual([]);
    expect(result.rows).toHaveLength(2);

    expect(result.rows[0]).toEqual({
      id: 'S01-Q01',
      setNo: 1,
      qNo: 1,
      type: 'single_blank',
      category: '品詞',
      passageIds: [],
      question: 'Please ____ the report by Friday.',
      choices: {
        A: 'submit',
        B: 'submitting',
        C: 'submitted',
        D: 'submission',
      },
      answer: 'A',
      translation: '金曜日までに報告書を提出してください。',
      explanation: '助動詞の後には原形を置きます。',
      evidences: [],
    });

    expect(result.rows[1]).toMatchObject({
      id: 'S01-Q02',
      type: 'multi_passage',
      passageIds: ['P001', 'P002'],
      question: 'Line 1\nLine 2, with comma',
      answer: 'C',
      explanation: '1行目\n2行目',
      evidences: [
        { passageId: 'P001', quote: 'first quote' },
        { passageId: 'P002', quote: 'second quote' },
      ],
    });
  });

  it('途中の空行・空白行・カンマのみ行をスキップしつつ、実際のスプレッドシート行番号を保持する', () => {
    const csv = [
      QUESTION_HEADER, // 1行目
      'S01-Q01,1,1,single_blank,品詞,,Q1 ____,A1,B1,C1,D1,A,,,', // 2行目
      '', // 3行目（空行）
      '   ', // 4行目（空白のみ）
      ',,,,,,,,,,,,,,', // 5行目（カンマのみ）
      'S01-Q02,1,2,single_blank,語彙,,Q2 ____,A2,B2,C2,D2,Z,,,', // 6行目（answer不正）
    ].join('\n');

    const result = parseCsvText(csv);

    expect(result.kind).toBe('questions');
    expect(result.rows).toHaveLength(1);
    expect(result.errors).toEqual([
      expect.objectContaining({
        rowNumber: 6,
        recordId: 'S01-Q02',
        field: 'answer',
      }),
    ]);
  });

  it('ID重複を検出し、1回目の行に別エラーがあっても2回目の重複を見逃さない', () => {
    const csv = [
      QUESTION_HEADER,
      'S01-Q01,1,1,single_blank,品詞,,Q1 ____,A1,B1,C1,D1,INVALID,,,', // 2行目: answer不正
      'S01-Q01,1,2,single_blank,語彙,,Q2 ____,A2,B2,C2,D2,B,,,', // 3行目: ID重複
    ].join('\n');

    const result = parseCsvText(csv);

    expect(result.kind).toBe('questions');
    expect(result.rows).toEqual([]);
    expect(result.errors).toHaveLength(2);
    expect(result.errors[0]).toMatchObject({
      rowNumber: 2,
      recordId: 'S01-Q01',
      field: 'answer',
    });
    expect(result.errors[1]).toMatchObject({
      rowNumber: 3,
      recordId: 'S01-Q01',
      field: 'id',
    });
    expect(result.errors[1]?.message).toContain('2 行目と重複');
  });

  it('必須列の欠落・種類判別不能・文字化けを検出する', () => {
    const unknownResult = parseCsvText('foo,bar\n1,2');
    expect(unknownResult.kind).toBe('unknown');
    expect(unknownResult.errors[0]?.rowNumber).toBe(1);

    const missingHeaderResult = parseCsvText('id,choice_a,answer\nS01-Q01,optA,A');
    expect(missingHeaderResult.kind).toBe('questions');
    expect(missingHeaderResult.rows).toEqual([]);
    expect(missingHeaderResult.errors[0]?.rowNumber).toBe(1);
    expect(missingHeaderResult.errors[0]?.message).toContain('必須列が不足しています');
    expect(missingHeaderResult.errors[0]?.message).toContain('set_no');

    const garbledResult = parseCsvText(`${QUESTION_HEADER}\nS01-Q01,1,1,single_blank,\uFFFD`);
    expect(garbledResult.kind).toBe('unknown');
    expect(garbledResult.errors[0]?.rowNumber).toBe(0);
    expect(garbledResult.errors[0]?.message).toContain('UTF-8');
  });

  it('PapaParseの構文エラー（クォート未閉鎖・列数不一致）を行番号付きで報告する', () => {
    const unclosedQuoteCsv = [
      QUESTION_HEADER,
      'S01-Q01,1,1,single_blank,品詞,,"unclosed quote,A1,B1,C1,D1,A,,,',
    ].join('\n');

    const unclosedResult = parseCsvText(unclosedQuoteCsv);
    expect(unclosedResult.kind).toBe('questions');
    expect(unclosedResult.rows).toEqual([]);
    expect(unclosedResult.errors.some((e) => e.rowNumber === 2 && e.message.includes('ダブルクォート'))).toBe(
      true
    );

    const tooManyFieldsCsv = [
      QUESTION_HEADER,
      'S01-Q01,1,1,single_blank,品詞,,Q1,A1,B1,C1,D1,A,,,,extra',
    ].join('\n');

    const tooManyResult = parseCsvText(tooManyFieldsCsv);
    expect(tooManyResult.rows).toEqual([]);
    expect(tooManyResult.errors).toEqual([
      expect.objectContaining({
        rowNumber: 2,
        message: expect.stringContaining('列数がヘッダーより多くなっています'),
      }),
    ]);
  });

  it('数値異常・選択肢重複・typeとpassage_ids/evidenceの不整合を検出する', () => {
    const csv = [
      QUESTION_HEADER,
      // 2行目: set_no非数値, q_no小数
      'S01-Q01,abc,1.5,single_blank,品詞,,Q1,A1,B1,C1,D1,A,,,',
      // 3行目: single_blank なのに passage_ids あり
      'S01-Q02,1,2,single_blank,品詞,P001,Q2,A1,B1,C1,D1,A,,,',
      // 4行目: single_passage なのに passage_ids が空
      'S01-Q03,1,3,single_passage,要旨,,Q3,A1,B1,C1,D1,A,,,',
      // 5行目: single_passage なのに passage_ids が2件
      'S01-Q04,1,4,single_passage,要旨,"P001,P002",Q4,A1,B1,C1,D1,A,,,',
      // 6行目: multi_passage なのに passage_ids が1件
      'S01-Q05,1,5,multi_passage,照合,P001,Q5,A1,B1,C1,D1,A,,,',
      // 7行目: passage_ids に重複 + evidence が未参照の P999 を指定
      'S01-Q06,1,6,multi_passage,照合,"P001,P001",Q6,A1,B1,C1,D1,A,,,P999::quote',
      // 8行目: 選択肢重複 + answer不正が別列でも同時に報告される
      'S01-Q07,1,7,single_blank,品詞,,Q7,same,same,C1,D1,E,,,',
    ].join('\n');

    const result = parseCsvText(csv);

    expect(result.rows).toEqual([]);

    const errorsByRow = (row: number) => result.errors.filter((e) => e.rowNumber === row);

    expect(errorsByRow(2).map((e) => e.field)).toEqual(expect.arrayContaining(['set_no', 'q_no']));
    expect(errorsByRow(3)).toEqual([expect.objectContaining({ field: 'passage_ids' })]);
    expect(errorsByRow(4)).toEqual([expect.objectContaining({ field: 'passage_ids' })]);
    expect(errorsByRow(5)).toEqual([expect.objectContaining({ field: 'passage_ids' })]);
    expect(errorsByRow(6)).toEqual([expect.objectContaining({ field: 'passage_ids' })]);
    expect(errorsByRow(7).map((e) => e.field)).toEqual(
      expect.arrayContaining(['passage_ids', 'evidence'])
    );
    expect(errorsByRow(8).map((e) => e.field)).toEqual(
      expect.arrayContaining(['choice_a', 'answer'])
    );
  });
});

describe('parseCsvText (passages)', () => {
  it('passages.csv（GFMテーブルやセル内改行を含む）をパースでき、重複IDを検出する', () => {
    const csv = [
      PASSAGE_HEADER,
      'P001,email,Meeting Notice,"Hi team,\n\nLet us meet tomorrow.",チームのみなさん、明日打ち合わせしましょう。',
      'P002,table,,"| Item | Price |\n| --- | --- |\n| Pen | $2 |",',
      'P001,notice,Duplicate,Body,',
    ].join('\n');

    const result = parseCsvText(csv);

    expect(result.kind).toBe('passages');
    expect(result.rows).toEqual([
      {
        passageId: 'P001',
        docType: 'email',
        title: 'Meeting Notice',
        content: 'Hi team,\n\nLet us meet tomorrow.',
        translation: 'チームのみなさん、明日打ち合わせしましょう。',
      },
      {
        passageId: 'P002',
        docType: 'table',
        title: '',
        content: '| Item | Price |\n| --- | --- |\n| Pen | $2 |',
        translation: '',
      },
    ]);
    expect(result.errors).toEqual([
      expect.objectContaining({
        rowNumber: 4,
        recordId: 'P001',
        field: 'passage_id',
      }),
    ]);
  });
});

describe('複合フィールドパーサー', () => {
  it('parsePassageIds は各種区切り文字を許容する', () => {
    expect(parsePassageIds('P001, P002、P003;P004\nP005')).toEqual([
      'P001',
      'P002',
      'P003',
      'P004',
      'P005',
    ]);
  });

  it('parseEvidences は単一引用と passageId::quote の混在を処理できる', () => {
    expect(parseEvidences('plain quote || P001::first || P002::line1\nline2')).toEqual([
      { quote: 'plain quote' },
      { passageId: 'P001', quote: 'first' },
      { passageId: 'P002', quote: 'line1\nline2' },
    ]);
  });
});

describe('fixtures サンプルCSVの整合性', () => {
  it('passages.sample.csv と questions.sample.csv がエラーなしでパースでき、参照整合性も満たす', () => {
    const passagesResult = parseCsvText(samplePassagesCsv);
    const questionsResult = parseCsvText(sampleQuestionsCsv);

    expect(passagesResult.kind).toBe('passages');
    if (passagesResult.kind !== 'passages') return;
    expect(passagesResult.errors).toEqual([]);
    expect(passagesResult.rows.length).toBeGreaterThanOrEqual(3);

    expect(questionsResult.kind).toBe('questions');
    if (questionsResult.kind !== 'questions') return;
    expect(questionsResult.errors).toEqual([]);
    expect(questionsResult.rows.length).toBeGreaterThanOrEqual(8);

    // 4種類すべての問題タイプが含まれていること
    const types = new Set(questionsResult.rows.map((q) => q.type));
    expect(types).toEqual(
      new Set(['single_blank', 'single_passage', 'multi_passage', 'passage_blank'])
    );

    // 全 passageIds と evidence.passageId が passages.sample.csv に存在すること
    const passageIds = new Set(passagesResult.rows.map((p) => p.passageId));
    for (const q of questionsResult.rows) {
      for (const pid of q.passageIds) {
        expect(passageIds.has(pid)).toBe(true);
      }
      for (const ev of q.evidences) {
        if (ev.passageId) {
          expect(passageIds.has(ev.passageId)).toBe(true);
        }
      }
    }
  });
});
