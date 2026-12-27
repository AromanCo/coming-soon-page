import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { URL } from "node:url";
import { NOTE_PLACES, isComplete, readResult } from "../src/lib/scent-quiz/result.ts";
import { QUIZ_STORAGE_KEY, answer, back, clearSession, isFinished, loadSession, newSession, saveSession, skip } from "../src/lib/scent-quiz/session.ts";
import { SCENT_ARCHETYPES } from "../src/lib/scent-quest/scoring.ts";

const quiz = JSON.parse(readFileSync(new URL("../src/lib/scent-quiz/quiz.json", import.meta.url), "utf8"));
const first = Object.fromEntries(quiz.questions.map((q) => [q.id, q.options[0].id]));

function* everyAnswer(index = 0, answers = {}) {
  const question = quiz.questions[index];
  if (!question) { yield answers; return; }
  for (const option of question.options) yield* everyAnswer(index + 1, { ...answers, [question.id]: option.id });
}
const all = [...everyAnswer()].map((answers) => ({ answers, result: readResult(quiz, answers) }));

function memoryStorage(initial = {}) {
  const items = new Map(Object.entries(initial));
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, value), removeItem: (key) => items.delete(key) };
}

test("quiz data is well formed and keeps the public result addresses", () => {
  const moods = new Set(quiz.moods.map((m) => m.key));
  assert.equal(quiz.questions.length, 7);
  assert.deepEqual(quiz.questions.filter((q) => q.optional).map((q) => q.id), ["dislike"]);
  assert.deepEqual(quiz.moods.map(({ slug, title, subtitle }) => ({ slug, title, subtitle })),
    SCENT_ARCHETYPES.map(({ slug, title, subtitle }) => ({ slug, title, subtitle })), "shared links from the first quiz must keep working");
  for (const item of [...quiz.questions.flatMap((q) => q.options), ...quiz.notes]) for (const key of Object.keys(item.scores)) assert.ok(moods.has(key), key);
  for (const list of [quiz.questions, quiz.notes, ...quiz.questions.map((q) => q.options)]) assert.equal(new Set(list.map((x) => x.id)).size, list.length);
});

test("every mood is reachable and none dominates", () => {
  assert.equal(all.length, 24_576);
  const counts = new Map(quiz.moods.map((m) => [m.slug, 0]));
  for (const { result } of all) counts.set(result.mood.slug, counts.get(result.mood.slug) + 1);
  for (const [slug, count] of counts) {
    const share = count / all.length;
    assert.ok(share > 0.04 && share < 0.12, `${slug}: ${(share * 100).toFixed(1)}%`);
  }
});

test("each result has one note per place and every note can appear", () => {
  const seen = new Set();
  for (const { result } of all) for (const place of NOTE_PLACES) {
    assert.equal(result.notes[place].place, place);
    seen.add(result.notes[place].id);
  }
  assert.equal(seen.size, quiz.notes.length);
});

test("a disliked group is never suggested", () => {
  const groups = Object.fromEntries(quiz.questions.at(-1).options.map((o) => [o.id, o.excludes ?? []]));
  for (const { answers, result } of all) for (const note of Object.values(result.notes))
    assert.ok(!groups[answers.dislike].some((key) => key in note.scores), `${answers.dislike}: ${note.id}`);
});

test("people with the same mood can get different notes", () => {
  const trios = new Map();
  for (const { result } of all) {
    const trio = NOTE_PLACES.map((place) => result.notes[place].id).join("+");
    trios.set(result.mood.slug, (trios.get(result.mood.slug) ?? new Set()).add(trio));
  }
  for (const [slug, set] of trios) assert.ok(set.size >= 10, `${slug}: ${set.size}`);
});

test("the last question can be skipped, the others cannot", () => {
  const { dislike, ...required } = first;
  assert.ok(dislike);
  assert.equal(isComplete(quiz, required), true);
  assert.deepEqual(readResult(quiz, required), readResult(quiz, { ...required, dislike: "none" }));
  const { place, ...missing } = first;
  assert.ok(place);
  assert.throws(() => readResult(quiz, missing), /Incomplete/);
  assert.deepEqual(skip(quiz, newSession()), newSession());
});

test("answering, going back and changing an answer", () => {
  let s = newSession();
  s = answer(quiz, s, "place", "among-trees");
  assert.deepEqual(answer(quiz, s, "place", "warm-dusk"), s, "a second tap on the previous question is ignored");
  assert.deepEqual(answer(quiz, s, "shop", "unknown"), s);
  s = back(s);
  assert.deepEqual(s, { index: 0, answers: { place: "among-trees" } });
  assert.deepEqual(back(s), s);
  s = answer(quiz, s, "place", "warm-dusk");
  assert.deepEqual(s, { index: 1, answers: { place: "warm-dusk" } });
  for (const q of quiz.questions.slice(1, -1)) s = answer(quiz, s, q.id, q.options[0].id);
  assert.equal(isFinished(quiz, s), false);
  s = skip(quiz, answer(quiz, s, "nope", "nope"));
  assert.equal(isFinished(quiz, s), true);
  assert.ok(readResult(quiz, s.answers).mood);
});

test("skipping after going back removes the earlier dislike", () => {
  const s = skip(quiz, { index: 6, answers: first });
  assert.equal("dislike" in s.answers, false);
});

test("a refresh resumes at the same question with the same answers", () => {
  const storage = memoryStorage();
  const session = answer(quiz, answer(quiz, newSession(), "place", "coffee-cup"), "shop", "carpentry");
  assert.equal(saveSession(storage, quiz, session, 1000), true);
  assert.deepEqual(loadSession(storage, quiz, 2000), session);
  clearSession(storage);
  assert.equal(loadSession(storage, quiz, 2000), null);
});

test("stored data that is old, broken or from another version is not trusted", () => {
  const stored = (value) => memoryStorage({ [QUIZ_STORAGE_KEY]: typeof value === "string" ? value : JSON.stringify(value) });
  const good = { version: quiz.version, savedAt: 1000, index: 7, answers: first };
  assert.deepEqual(loadSession(stored(good), quiz, 2000), { index: 7, answers: first });
  for (const bad of ["{", "null", "7", { ...good, version: 1 }, { ...good, index: -1 }, { ...good, index: 1.5 }, { ...good, answers: null }, { ...good, savedAt: "x" }])
    assert.equal(loadSession(stored(bad), quiz, 2000), null, JSON.stringify(bad));
  assert.equal(loadSession(stored(good), quiz, 1000 + 31 * 24 * 60 * 60 * 1000), null, "older than 30 days");
  assert.deepEqual(loadSession(stored({ ...good, answers: { ...first, weather: "gone" } }), quiz, 2000).index, 2, "resumes at the question whose option no longer exists");
});

test("blocked browser storage never breaks the quiz", () => {
  const fail = () => { throw new Error("blocked"); };
  const storage = { getItem: fail, setItem: fail, removeItem: fail };
  assert.equal(saveSession(storage, quiz, newSession()), false);
  assert.equal(loadSession(storage, quiz), null);
  assert.doesNotThrow(() => clearSession(storage));
});
