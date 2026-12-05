import Dexie, { type EntityTable } from 'dexie';
import type { Bookmark, Passage, Question, StudyLog, StudySession } from '../types/domain';

class GtecDatabase extends Dexie {
  questions!: EntityTable<Question, 'id'>;
  passages!: EntityTable<Passage, 'passageId'>;
  studyLogs!: EntityTable<StudyLog, 'id'>;
  studySessions!: EntityTable<StudySession, 'sessionId'>;
  bookmarks!: EntityTable<Bookmark, 'questionId'>;

  constructor() {
    super('GtecReadingTrainerDB');
    this.version(1).stores({
      questions: 'id, setNo, type, category, [setNo+qNo], *passageIds',
      passages: 'passageId, docType',
      studyLogs: '++id, sessionId, questionId, answeredAt, [questionId+answeredAt]',
      studySessions: 'sessionId, mode, status, setNo, startedAt, completedAt, [setNo+completedAt]',
      bookmarks: 'questionId, createdAt',
    });
  }
}

export const db = new GtecDatabase();