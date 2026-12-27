import type { QuizData, QuizNote } from "@/lib/scent-quiz/result";
import quizJson from "@/lib/scent-quiz/quiz.json";

export const QUIZ = quizJson as unknown as QuizData;
export const NOTES = QUIZ.notes;

const notesById = new Map(NOTES.map((note) => [note.id, note]));

export function noteOf(id: string): QuizNote {
  const note = notesById.get(id);
  if (!note) throw new Error(`Unknown note: ${id}`);
  return note;
}
