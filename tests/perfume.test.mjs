import assert from "node:assert/strict";
import { test } from "node:test";
import "./helpers/app-imports.mjs";

const { NOTES, QUIZ } = await import("../src/lib/perfume/catalog.ts");
const { AMOUNTS, EDIT_TOKEN, NAME_MAX, PERFUME_CODE, PLACES, cleanName, nameLength, parsePerfume } =
  await import("../src/lib/perfume/model.ts");
const words = await import("../src/lib/perfume/words.ts");
const secrets = await import("../src/lib/perfume/secrets.ts");
const { EMPTY, liquidOf, noteColour } = await import("../src/lib/bottle/colour.ts");
const { notesFor, notesOfMood, readResult } = await import("../src/lib/scent-quiz/result.ts");
const { qrPicture } = await import("../src/lib/qr.ts");

const mid = { top: "mid", heart: "mid", base: "mid" };
const good = { name: "باران", top: "lemon", heart: "rose", base: "cedar", amounts: mid };

test("a perfume is accepted only with known notes in their own places", () => {
  assert.deepEqual(parsePerfume({ ...good, extra: "dropped", name: "  باران \n نرم " }, NOTES), { ...good, name: "باران نرم" });
  for (const bad of [
    null,
    "text",
    [],
    { ...good, top: "rose" },
    { ...good, base: "unknown" },
    { ...good, amounts: undefined },
    { ...good, amounts: { ...mid, top: "huge" } },
    { ...good, amounts: { ...mid, top: "__proto__" } },
    { ...good, name: "   " },
    { ...good, name: "\u202E\u200B" },
    { ...good, name: 12 },
    { ...good, name: "ب".repeat(NAME_MAX + 1) },
  ]) assert.equal(parsePerfume(bad, NOTES), null, JSON.stringify(bad));
});

test("names keep half spaces and lose what could disguise them", () => {
  assert.equal(cleanName("گل\u200cهای من"), "گل\u200cهای من");
  assert.equal(cleanName("abc\u202Edef"), "abc def");
  assert.equal(nameLength("🌙🌙"), 2);
});

test("codes are readable, random and not guessable from each other", () => {
  const codes = new Set(Array.from({ length: 3000 }, secrets.newPerfumeCode));
  assert.ok(codes.size > 2990);
  for (const code of codes) assert.match(code, PERFUME_CODE);
  const token = secrets.newEditToken();
  assert.match(token, EDIT_TOKEN);
  assert.match(secrets.hashEditToken(token), /^[0-9a-f]{64}$/u);
  assert.notEqual(secrets.newEditToken(), token);
});

test("every note has a family, a colour and can be searched", () => {
  const grouped = words.FAMILIES.flatMap(({ notes }) => notes);
  assert.deepEqual([...grouped].sort(), NOTES.map(({ id }) => id).sort());
  for (const note of NOTES) {
    assert.match(noteColour(note.id), /^#[0-9a-f]{6}$/u);
    assert.ok(words.searchNotes(note.name).some(({ id }) => id === note.id), note.id);
  }
  assert.deepEqual(words.searchNotes("وانيل").map(({ id }) => id), ["vanilla"]);
  assert.deepEqual(words.searchNotes(" \u200c "), []);
  assert.deepEqual(words.searchNotes("عود"), []);
});

test("samples are real perfumes", () => {
  for (const sample of words.SAMPLES) assert.deepEqual(parsePerfume(sample, NOTES), sample);
});

test("the sentence says only the amounts that are not ordinary", () => {
  const text = (mix) => words.sentence(mix).map(({ lead, note, end }) => lead + note + end).join(" ");
  assert.equal(text(good), "اولش لیمو، بعدش رز، آخرش سدر.");
  assert.equal(text({ ...good, amounts: { top: "low", heart: "mid", base: "high" } }), "اولش یه کم لیمو، بعدش رز، آخرش کلی سدر.");
});

test("advice speaks about a heavy base and nothing else", () => {
  for (const top of AMOUNTS) for (const heart of AMOUNTS) for (const base of AMOUNTS) {
    const advice = words.adviceFor({ ...good, amounts: { top, heart, base } });
    const expected = base === "high" && (heart === "low" || top === "low" || (heart === "high" && top === "high"));
    assert.equal(advice !== null, expected, `${top} ${heart} ${base}`);
  }
  assert.match(words.adviceFor({ ...good, amounts: { top: "low", heart: "low", base: "high" } }).text, /بوی رز رو بپوشونه/u);
});

test("phone mistakes are named, and only real numbers pass", () => {
  for (const value of ["09121234567", "۰۹۱۲ ۱۲۳ ۴۵۶۷", "+98 912 123 4567", "00989121234567", "٠٩١٢١٢٣٤٥٦٧", "9121234567"]) {
    assert.equal(words.phoneProblem(value, "باران"), "", value);
    assert.equal(words.phoneDigits(value), "09121234567");
  }
  assert.match(words.phoneProblem("", "باران"), /«باران»/u);
  assert.match(words.phoneProblem("0912", ""), /۷ رقمش جا مونده/u);
  assert.match(words.phoneProblem("02112345678", ""), /با ۰۹ شروع/u);
  assert.match(words.phoneProblem("091212345678", ""), /۱ رقم زیادی/u);
});

test("more of a note makes its layer taller, and an empty bottle has no colour", () => {
  const layers = (amounts) => {
    const liquid = liquidOf({ ...good, amounts });
    return { base: liquid[9], heart: liquid[10] - liquid[9], top: 1 - liquid[10] };
  };
  for (const place of PLACES) {
    const [low, ordinary, high] = AMOUNTS.map((amount) => layers({ ...mid, [place]: amount })[place]);
    assert.ok(low < ordinary && ordinary < high, place);
  }
  assert.ok(EMPTY.slice(0, 9).every((value) => value === 0));
  const live = liquidOf(good, { live: { place: "top", level: 2 } });
  assert.deepEqual(live, liquidOf({ ...good, amounts: { ...mid, top: "high" } }));
});

test("the bottle in the quiz ends on the same notes as the result", () => {
  const answers = Object.fromEntries(QUIZ.questions.map((question) => [question.id, question.options.at(-1).id]));
  assert.deepEqual(notesFor(QUIZ, answers), readResult(QUIZ, answers).notes);
  assert.doesNotThrow(() => notesFor(QUIZ, {}));
  for (const { key } of QUIZ.moods) for (const place of PLACES) assert.equal(notesOfMood(QUIZ, key)[place].place, place);
});

test("the QR is one closed path of a valid size", () => {
  const { size, path } = qrPicture("https://aroman.ir/c/ARM-7K4Q9");
  assert.equal((size - 17) % 4, 0);
  assert.match(path, /^M[\d.\-MmHhVvAaZz ]+z$/u);
  assert.equal(path.includes("NaN"), false);
});
