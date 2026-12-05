import {
  bookmarkRepository,
  passageRepository,
  questionRepository,
  studyLogRepository,
} from '@/db/repositories';
import { STUDY_SESSION_MODES, type Passage, type Question, type StudySessionMode } from '@/types/domain';

export interface QuizQueryParams {
  mode: StudySessionMode;
  setNo?: number;
  category?: string;
  questionIds?: string[];
}

export interface ResolvedQuizContent {
  query: QuizQueryParams;
  title: string;
  questions: Question[];
  passages: Passage[];
}

function isStudySessionMode(value: string | null): value is StudySessionMode {
  return value !== null && (STUDY_SESSION_MODES as readonly string[]).includes(value);
}

export function parseQuizSearchParams(searchParams: URLSearchParams): QuizQueryParams | null {
  const modeParam = searchParams.get('mode');
  if (!isStudySessionMode(modeParam)) return null;

  const setNoRaw = searchParams.get('setNo');
  const setNoParsed = setNoRaw ? Number(setNoRaw) : undefined;
  const setNo =
    setNoParsed !== undefined && Number.isInteger(setNoParsed) && setNoParsed > 0
      ? setNoParsed
      : undefined;

  const category = searchParams.get('category')?.trim() || undefined;

  const idsRaw = searchParams.get('ids');
  const questionIds = idsRaw
    ? idsRaw
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
    : undefined;

  if (modeParam === 'set' && setNo === undefined) return null;
  if (modeParam === 'category' && !category) return null;

  return {
    mode: modeParam,
    ...(setNo !== undefined ? { setNo } : {}),
    ...(category !== undefined ? { category } : {}),
    ...(questionIds && questionIds.length > 0 ? { questionIds } : {}),
  };
}

export function buildQuizPath(query: QuizQueryParams): string {
  const params = new URLSearchParams();
  params.set('mode', query.mode);
  if (query.setNo !== undefined) params.set('setNo', String(query.setNo));
  if (query.category) params.set('category', query.category);
  if (query.questionIds && query.questionIds.length > 0) {
    params.set('ids', query.questionIds.join(','));
  }
  return `/quiz?${params.toString()}`;
}

export async function loadQuizContent(query: QuizQueryParams): Promise<ResolvedQuizContent> {
  let questions: Question[] = [];
  let title = 'Practice';

  if (query.questionIds && query.questionIds.length > 0) {
    questions = await questionRepository.getByIds(query.questionIds);
    title = query.mode === 'review_wrong' ? 'Retry Wrong Questions' : 'Custom Practice';
  } else if (query.mode === 'set' && query.setNo !== undefined) {
    questions = await questionRepository.getBySetNo(query.setNo);
    title = `Set ${query.setNo}`;
  } else if (query.mode === 'review_wrong') {
    const [allQuestions, latestMap] = await Promise.all([
      questionRepository.getAll(),
      studyLogRepository.getLatestByQuestionMap(),
    ]);
    questions = allQuestions.filter((q) => {
      const latest = latestMap.get(q.id);
      return latest !== undefined && !latest.isCorrect;
    });
    title = 'Wrong Questions';
  } else if (query.mode === 'bookmark') {
    const [allQuestions, bookmarkIds] = await Promise.all([
      questionRepository.getAll(),
      bookmarkRepository.getAllIds(),
    ]);
    questions = allQuestions.filter((q) => bookmarkIds.has(q.id));
    title = 'Bookmarked Questions';
  } else if (query.mode === 'category' && query.category) {
    const allQuestions = await questionRepository.getAll();
    questions = allQuestions.filter((q) => q.category === query.category);
    title = `Category: ${query.category}`;
  }

  const passageIds = [...new Set(questions.flatMap((q) => q.passageIds))];
  const passages = await passageRepository.getByIds(passageIds);

  return { query, title, questions, passages };
}
