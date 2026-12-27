import { NOTES, noteOf } from "./catalog";
import { PLACES, type Amount, type Mix, type Perfume, type Place } from "./model";

export const PLACE_WORD: Record<Place, string> = { top: "اولش", heart: "بعدش", base: "آخرش" };
export const AMOUNT_WORD: Record<Amount, string> = { low: "یه کم", mid: "معمولی", high: "کلی" };

/** Inside the sentence an ordinary amount goes without saying. */
export const amountBefore = (amount: Amount) => (amount === "mid" ? "" : `${AMOUNT_WORD[amount]} `);

/** «اولش یه کم لیمو، بعدش رز، آخرش کلی سدر.» in parts, so the notes can stand out. */
export const sentence = (mix: Mix) =>
  PLACES.map((place, index) => ({
    place,
    lead: `${PLACE_WORD[place]} ${amountBefore(mix.amounts[place])}`,
    note: noteOf(mix[place]).name,
    end: index < PLACES.length - 1 ? "،" : ".",
  }));

export const noteNames = (mix: Pick<Mix, Place>) => PLACES.map((place) => noteOf(mix[place]).name).join("، ");

/**
 * Families only help someone find a note faster. They are a first proposal and
 * a perfumer still has to confirm them, like the advice below.
 */
export const FAMILIES: readonly { name: string; notes: readonly string[] }[] = [
  { name: "مرکبات", notes: ["bergamot", "lemon", "mandarin", "grapefruit"] },
  { name: "تازه و خنک", notes: ["mint", "sea-breeze", "lavender", "green-tea", "rain"] },
  { name: "گلی", notes: ["orange-blossom", "rose", "jasmine", "violet", "iris"] },
  { name: "چوبی", notes: ["pine", "cedar", "sandalwood", "vetiver"] },
  { name: "گرم", notes: ["saffron", "coffee", "amber", "vanilla", "cocoa", "incense"] },
];

const OTHER_NAMES: Record<string, string> = {
  "orange-blossom": "بهارنارنج",
  rose: "گل محمدی گل سرخ",
  jasmine: "یاسمن",
  mint: "نعنا",
  lavender: "لوندر",
  cocoa: "شکلات",
  rain: "بارون",
  incense: "کندر",
  bergamot: "برگاموت",
  iris: "ایریس",
  vetiver: "خس",
  sandalwood: "صندل",
};

/** Arabic letters, half spaces and vowel marks must not hide a match. */
const plain = (text: string) =>
  text
    .replace(/ي/gu, "ی")
    .replace(/ك/gu, "ک")
    .replace(/[آأ]/gu, "ا")
    .replace(/\p{Mn}|\u200c|\s/gu, "");

export function searchNotes(query: string) {
  const wanted = plain(query);
  if (!wanted) return [];
  return NOTES.filter((note) => {
    const family = FAMILIES.find(({ notes }) => notes.includes(note.id));
    return [`${note.name} ${OTHER_NAMES[note.id] ?? ""}`, family?.name ?? ""].some((text) =>
      plain(text).includes(wanted),
    );
  });
}

export type Advice = { key: string; text: string; action: string };

/** One gentle remark at most. It never stops anyone. */
export function adviceFor(mix: Mix): Advice | null {
  const { top, heart, base } = mix.amounts;
  if (base !== "high") return null;

  const everythingHigh = top === "high" && heart === "high";
  const covered: Place | null = heart === "low" ? "heart" : top === "low" ? "top" : null;
  if (!everythingHigh && !covered) return null;

  const baseName = noteOf(mix.base).name;
  return {
    key: [covered ?? "all", mix.top, mix.heart, mix.base].join("/"),
    text: covered
      ? `یه چیزی بگم؟ این‌قدر ${baseName} ممکنه بوی ${noteOf(mix[covered]).name} رو بپوشونه.`
      : "یه چیزی بگم؟ هر سه‌تاش کلیه و ممکنه هیچ‌کدوم خوب جلو نیاد.",
    action: `${baseName} رو کمتر کن`,
  };
}

export const SAMPLES: readonly Perfume[] = [
  { name: "باران", top: "sea-breeze", heart: "rain", base: "vetiver", amounts: { top: "mid", heart: "high", base: "mid" } },
  { name: "یلدا", top: "mandarin", heart: "rose", base: "incense", amounts: { top: "mid", heart: "mid", base: "high" } },
  { name: "خرداد", top: "lemon", heart: "green-tea", base: "sandalwood", amounts: { top: "mid", heart: "high", base: "low" } },
  { name: "خونه", top: "grapefruit", heart: "saffron", base: "vanilla", amounts: { top: "high", heart: "mid", base: "mid" } },
];

/** What is said when someone dislikes a smell, and what the result says later. */
export const DISLIKE_WORDS: Record<string, { now: string; later: string }> = {
  sweet: { now: "باشه، چیز شیرین توش نمی‌ذاریم.", later: "بوی شیرین نداره، همون‌طور که خواستی." },
  flowers: { now: "باشه، گل توش نمی‌ذاریم.", later: "بوی گل نداره، همون‌طور که خواستی." },
  "smoke-leather": { now: "باشه، دود و چرم توش نمی‌ذاریم.", later: "بوی دود و چرم نداره، همون‌طور که خواستی." },
  none: { now: "چه خوب، دستمون بازه.", later: "" },
};

export const persianDigits = (value: string | number) =>
  String(value).replace(/\d/gu, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);

export const latinDigits = (value: string) =>
  value
    .replace(/[۰-۹]/gu, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/gu, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));

/** Digits as they are dialled at home: 09… */
export const phoneDigits = (value: string) =>
  latinDigits(value)
    .replace(/\D/gu, "")
    .replace(/^(0098|98)(?=9)/u, "0")
    .replace(/^9/u, "09");

/** Says what is wrong with the number, or nothing when it is fine. */
export function phoneProblem(value: string, name: string) {
  const digits = phoneDigits(value);
  if (!digits) return `شماره‌ت رو بنویس که ${name ? `«${name}»` : "عطرت"} گم نشه.`;
  if (!digits.startsWith("09") && digits !== "0") {
    return "شمارهٔ موبایل با ۰۹ شروع می‌شه. یه نگاه دیگه بهش بنداز.";
  }
  if (digits.length < 11) return `انگار ${persianDigits(11 - digits.length)} رقمش جا مونده. شماره ۱۱ رقمه.`;
  if (digits.length > 11) return `${persianDigits(digits.length - 11)} رقم زیادی داره. شماره ۱۱ رقمه.`;
  return "";
}
