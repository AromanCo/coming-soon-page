/** AROMAN quiz v2: seven answers become one of twelve moods and three starting notes. */
export type Scores = Record<string, number>;
export type NotePlace = "top" | "heart" | "base";
export type QuizMood = { key: string; slug: string; title: string; subtitle: string; text: string };
export type QuizOption = { id: string; label: string; scores: Scores; excludes?: string[] };
export type QuizQuestion = { id: string; text: string; optional?: boolean; options: QuizOption[] };
export type QuizNote = { id: string; name: string; place: string; scores: Scores };
export type QuizData = { version: number; moods: QuizMood[]; questions: QuizQuestion[]; notes: QuizNote[] };
/** Question id to option id. An optional question that was skipped is simply absent. */
export type QuizAnswers = Record<string, string>;
export type QuizResult = { mood: QuizMood; notes: Record<NotePlace, QuizNote> };

export const NOTE_PLACES: readonly NotePlace[] = ["top", "heart", "base"];
const EPSILON = 1e-9;

export function findOption(question: QuizQuestion, answers: QuizAnswers): QuizOption | undefined {
  return question.options.find((option) => option.id === answers[question.id]);
}

export function isComplete(quiz: QuizData, answers: QuizAnswers): boolean {
  return quiz.questions.every((question) => question.optional || findOption(question, answers));
}

/**
 * Each mood's points as a share of the most it could have earned. Without this,
 * a mood that appears in more questions would win more often for no reason.
 */
export function moodShares(quiz: QuizData, answers: QuizAnswers): Scores {
  return Object.fromEntries(quiz.moods.map(({ key }) => {
    let points = 0, most = 0;
    for (const question of quiz.questions) {
      points += findOption(question, answers)?.scores[key] ?? 0;
      most += Math.max(0, ...question.options.map((option) => option.scores[key] ?? 0));
    }
    return [key, most ? points / most : 0];
  }));
}

/** Highest share wins. A tie goes to the mood the earliest question favoured. */
function pickMood(quiz: QuizData, answers: QuizAnswers, shares: Scores): QuizMood {
  const best = Math.max(...quiz.moods.map((mood) => shares[mood.key]));
  let tied = quiz.moods.filter((mood) => best - shares[mood.key] < EPSILON);
  for (const question of quiz.questions) {
    if (tied.length === 1) break;
    const scores = findOption(question, answers)?.scores ?? {};
    const top = Math.max(...tied.map((mood) => scores[mood.key] ?? 0));
    tied = tied.filter((mood) => (scores[mood.key] ?? 0) === top);
  }
  return tied[0];
}

function closeness(note: QuizNote, shares: Scores): number {
  const entries = Object.entries(note.scores);
  const length = Math.hypot(...entries.map(([, value]) => value));
  return entries.reduce((sum, [key, value]) => sum + value * (shares[key] ?? 0), 0) / length;
}

/** Notes come from the answers, not from the mood's name, and never from a disliked group. */
function pickNote(quiz: QuizData, place: NotePlace, shares: Scores, excluded: Set<string>): QuizNote {
  const candidates = quiz.notes.filter((note) =>
    note.place === place && !Object.keys(note.scores).some((key) => excluded.has(key)));
  if (!candidates.length) throw new Error(`No note left for ${place}`);
  return candidates.reduce((best, note) =>
    closeness(note, shares) > closeness(best, shares) + EPSILON ? note : best);
}

/** Three notes for the answers given so far, so the bottle can follow along. */
export function notesFor(quiz: QuizData, answers: QuizAnswers): QuizResult["notes"] {
  const shares = moodShares(quiz, answers);
  const excluded = new Set(quiz.questions.flatMap((question) => findOption(question, answers)?.excludes ?? []));
  return {
    top: pickNote(quiz, "top", shares, excluded),
    heart: pickNote(quiz, "heart", shares, excluded),
    base: pickNote(quiz, "base", shares, excluded),
  };
}

/** The notes closest to one mood, for a shared result that carries no answers. */
export function notesOfMood(quiz: QuizData, mood: string): QuizResult["notes"] {
  const pick = (place: NotePlace) => pickNote(quiz, place, { [mood]: 1 }, new Set());
  return { top: pick("top"), heart: pick("heart"), base: pick("base") };
}

export function readResult(quiz: QuizData, answers: QuizAnswers): QuizResult {
  if (!isComplete(quiz, answers)) throw new Error("Incomplete quiz");
  return { mood: pickMood(quiz, answers, moodShares(quiz, answers)), notes: notesFor(quiz, answers) };
}
