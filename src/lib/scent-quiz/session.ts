import type { QuizAnswers, QuizData } from "./result";

/** `index` equals the number of questions once the person has reached the result. */
export type QuizSession = { index: number; answers: QuizAnswers };
export type QuizStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const QUIZ_STORAGE_KEY = "aroman.quiz";
const KEEP_FOR_MS = 30 * 24 * 60 * 60 * 1000;

export const newSession = (): QuizSession => ({ index: 0, answers: {} });
export const isFinished = (quiz: QuizData, session: QuizSession) => session.index >= quiz.questions.length;

/** An answer for another question (a double tap, an old button) changes nothing. */
export function answer(quiz: QuizData, session: QuizSession, questionId: string, optionId: string): QuizSession {
  const question = quiz.questions[session.index];
  if (question?.id !== questionId || !question.options.some((option) => option.id === optionId)) return session;
  return { index: session.index + 1, answers: { ...session.answers, [questionId]: optionId } };
}

export function skip(quiz: QuizData, session: QuizSession): QuizSession {
  const question = quiz.questions[session.index];
  if (!question?.optional) return session;
  const answers = { ...session.answers };
  delete answers[question.id];
  return { index: session.index + 1, answers };
}

/** Going back keeps every answer, so the earlier choice is still selected. */
export const back = (session: QuizSession): QuizSession => ({ ...session, index: Math.max(0, session.index - 1) });

export function saveSession(storage: QuizStorage, quiz: QuizData, session: QuizSession, now = Date.now()): boolean {
  try {
    storage.setItem(QUIZ_STORAGE_KEY, JSON.stringify({ version: quiz.version, savedAt: now, ...session }));
    return true;
  } catch {
    return false; // Private mode or full storage: the quiz still works, it just cannot resume.
  }
}

export function clearSession(storage: QuizStorage): void {
  try { storage.removeItem(QUIZ_STORAGE_KEY); } catch { /* Nothing was stored. */ }
}

/** Returns null unless the stored quiz is this version, recent, and still makes sense. */
export function loadSession(storage: QuizStorage, quiz: QuizData, now = Date.now()): QuizSession | null {
  let stored: unknown;
  try { stored = JSON.parse(storage.getItem(QUIZ_STORAGE_KEY) ?? "null"); } catch { return null; }
  if (typeof stored !== "object" || stored === null) return null;
  const { version, savedAt, index, answers } = stored as Record<string, unknown>;
  if (version !== quiz.version || typeof savedAt !== "number" || now - savedAt > KEEP_FOR_MS) return null;
  if (typeof index !== "number" || !Number.isInteger(index) || index < 0) return null;
  if (typeof answers !== "object" || answers === null) return null;

  const known: QuizAnswers = {};
  for (const question of quiz.questions) {
    const value = (answers as Record<string, unknown>)[question.id];
    if (typeof value === "string" && question.options.some((option) => option.id === value)) known[question.id] = value;
  }
  // Never resume past a required question that has no answer.
  const firstGap = quiz.questions.findIndex((question) => !question.optional && !known[question.id]);
  const furthest = firstGap === -1 ? quiz.questions.length : firstGap;
  return { index: Math.min(index, furthest), answers: known };
}
