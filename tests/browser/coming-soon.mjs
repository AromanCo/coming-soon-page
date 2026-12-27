/**
 * Walks through the whole Coming Soon site in a real browser, against a running
 * server and its database:
 *
 *   BASE_URL=http://localhost:3000 node tests/browser/coming-soon.mjs [filter] [part/parts]
 *
 * For a server with a Telegram bot, also give the made-up values it runs with:
 * TELEGRAM_BOT, TELEGRAM_BOT_TOKEN and BOT_API_KEY. Without them the site must
 * behave as it does without a bot.
 *
 * Uses Chrome or Chromium from CHROME_PATH. It saves perfumes under made-up
 * numbers, so point it only at a local or throwaway database.
 */
/* global URL, URLSearchParams, document, getComputedStyle, HTMLCanvasElement, innerWidth, innerHeight, localStorage, scrollTo, sessionStorage, setTimeout, window */
import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { createHmac } from "node:crypto";
import process from "node:process";
import { chromium } from "playwright-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
assert.match(new URL(BASE).hostname, /^(localhost|127\.0\.0\.1)$/u, "only a local site may be tested");

const { TELEGRAM_BOT, TELEGRAM_BOT_TOKEN, BOT_API_KEY } = process.env;
const BOT = TELEGRAM_BOT ? { name: TELEGRAM_BOT, token: TELEGRAM_BOT_TOKEN, key: BOT_API_KEY } : null;

const filter = process.argv[2] ?? "";
const [part, parts] = (process.argv[3] ?? "0/1").split("/").map(Number);
const console_ = globalThis.console;
const cases = [];
const test = (name, run) => cases.push({ name, run });

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome",
  args: [
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
    // Lets a pretend Telegram on the web show the site from this computer.
    "--disable-features=LocalNetworkAccessChecks",
  ],
});

/** The windows each case opened, closed when it ends so they do not pile up. */
const opened = new AsyncLocalStorage();
let visitor = part * 80;
const uniquePhone = () => `0912${String(Date.now()).slice(-5)}${String(visitor % 100).padStart(2, "0")}`;

/** A visitor of their own: separate storage, and an address of their own for the limits. */
async function visit(path, { width = 390, height = 844, store = {}, script, scriptValue, ...options } = {}) {
  visitor += 1;
  const context = await browser.newContext({
    viewport: { width, height },
    reducedMotion: "reduce",
    acceptDownloads: true,
    extraHTTPHeaders: { "X-Forwarded-For": `198.51.100.${visitor}` },
    ...options,
  });
  opened.getStore().push(context);
  if (script) await context.addInitScript(script, scriptValue);
  await context.addInitScript((values) => {
    if (sessionStorage.getItem("prepared")) return;
    sessionStorage.setItem("prepared", "1");
    for (const [key, value] of Object.entries(values)) localStorage.setItem(key, JSON.stringify(value));
  }, store);

  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  page.problems = [];
  page.on("pageerror", (error) => page.problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") page.problems.push(message.text());
  });
  await page.goto(BASE + path);
  await page.locator("h1").first().waitFor();
  return page;
}

const at = async (page, path) => {
  await page.waitForURL(BASE + path);
  await page.locator("h1").first().waitFor();
};
const title = (page) => page.locator("h1").first().innerText();
const words = (page, selector = "main") => page.locator(selector).innerText();
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("aroman.perfume")));
const name = (page) => page.locator("#perfume-name");
const note = (page, label) => page.locator(".notes").getByRole("radio", { name: label, exact: true });
const amount = (page, value) => page.locator(`[data-amount=${value}]`);
const clause = (page, index) => page.locator(".sent button").nth(index);
const picture = (page, id) => page.locator(`.pic:has(img[src="/quiz/${id}.webp"])`);
const main = (page) => page.locator("main .btn").first();
const focusedId = (page) => page.evaluate(() => document.activeElement?.id);

/** Fully inside the window and not covered by anything. */
const reachable = (locator) =>
  locator.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return box.top >= 0 && box.bottom <= innerHeight + 1 && hit !== null && element.contains(hit);
  });

const SIX = {
  place: "flower-corner",
  shop: "flower-shop",
  weather: "mild-evening",
  treat: "plain-tea",
  occasion: "date",
  trace: "clean-skin",
};
const quizAt = (index, answers) => ({
  "aroman.quiz": { version: 2, savedAt: Date.now(), index, answers },
});
const perfume = (values = {}) => ({
  "aroman.perfume": {
    top: "lemon",
    heart: "rose",
    base: "cedar",
    amounts: { top: "mid", heart: "mid", base: "mid" },
    name: "باران",
    started: true,
    saved: false,
    ticket: null,
    settled: null,
    ...values,
  },
});

async function answerAll(page, options) {
  for (const id of options) {
    await picture(page, id).click();
    await picture(page, id).waitFor({ state: "detached" });
  }
}

async function keepNew(page, label = "باران") {
  await name(page).fill(label);
  await page.getByRole("button", { name: "نگهش دار" }).click();
  await at(page, "/save");
  await page.locator("[name=phone]").fill(uniquePhone());
  await page.getByRole("button", { name: "نگهش دار" }).click();
  await at(page, "/card");
}

test("home to card: name, notes, amounts, phone, both downloads", async () => {
  const page = await visit("/");
  await name(page).click();
  await page.keyboard.type("بهار");
  assert.match(await words(page, "#hint"), /۴ از ۱۴/u);
  await main(page).click();
  await at(page, "/make");
  assert.equal(await name(page).inputValue(), "بهار");

  await note(page, "نعناع").click();
  await amount(page, "low").click();
  await clause(page, 1).click();
  await note(page, "یاس").click();
  await amount(page, "low").click();
  await clause(page, 2).click();
  await amount(page, "high").click();
  assert.match(await title(page), /اولش یه کم نعناع، بعدش یه کم یاس، آخرش کلی سدر\./u);
  assert.match(await words(page, ".tip"), /سدر ممکنه بوی یاس/u);
  await page.getByRole("button", { name: "سدر رو کمتر کن" }).click();
  assert.equal(await page.locator(".tip").count(), 0);
  assert.equal((await stored(page)).amounts.base, "mid");

  await page.reload();
  await clause(page, 0).waitFor();
  assert.match(await title(page), /نعناع/u);
  await page.getByRole("button", { name: "نگهش دار" }).click();
  await at(page, "/save");
  assert.match(await title(page), /بهار/u);

  const phone = page.locator("[name=phone]");
  for (const [value, mistake] of [
    ["", /«بهار» گم نشه/u],
    ["0912", /۷ رقمش جا مونده/u],
    ["0212345678", /با ۰۹ شروع/u],
    ["091212345678", /۱ رقم زیادی/u],
  ]) {
    await phone.fill(value);
    await page.getByRole("button", { name: "نگهش دار" }).click();
    assert.match(await words(page, "#phone-mistake"), mistake);
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("name")), "phone");
    assert.equal(await phone.getAttribute("aria-invalid"), "true");
  }
  await phone.fill("0912");
  assert.equal(await words(page, "#phone-mistake"), "");
  await phone.fill(`+98 ${uniquePhone().slice(1)}`);
  await page.keyboard.press("Enter");
  await at(page, "/card");

  const text = await words(page);
  assert.match(text, /نگهش داشتیم/u);
  assert.match(text, /با همین شماره عطرت منتظرته/u);
  assert.match(text, /این کارت رو برای دوستات بفرست/u);
  assert.doesNotMatch(text, /0912|۰۹۱۲/u);
  const code = await words(page, ".code");
  assert.match(code, /^ARM-[2-9A-HJKMNP-TV-Z]{5}$/u);
  assert.doesNotMatch(JSON.stringify(await page.evaluate(() => ({ ...localStorage }))), /912\d{7}|phone/u);

  for (const [label, format] of [["استوری", "story"], ["پست", "post"]]) {
    await page.getByRole("radio", { name: label }).click();
    await page.locator(`.story.${format} img`).waitFor();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "دانلود" }).click(),
    ]);
    assert.equal(download.suggestedFilename(), `aroman-${code}-${format}.jpg`);
  }

  const friend = await visit(`/c/${code}`);
  assert.match(await words(friend), /یکی از دوستات اینو ساخته[\s\S]*بهار[\s\S]*یه کم نعناع/u);
  assert.match(await friend.title(), /«بهار»/u);
  assert.doesNotMatch(await friend.content(), /912\d{7}/u);
  await friend.getByRole("link", { name: "مال خودم رو بسازم" }).click();
  await at(friend, "/make");
  assert.equal(await name(friend).inputValue(), "", "a friend starts their own, not a copy");
  assert.deepEqual([...page.problems, ...friend.problems], []);
});

test("the footer leads to Instagram, Telegram and privacy", async () => {
  const page = await visit("/", { width: 320, height: 568 });
  const links = await page.locator("footer a").evaluateAll((all) => all.map((a) => [a.textContent, a.href]));
  assert.deepEqual(links, [
    ["اینستاگرام", "https://www.instagram.com/aroman_studio"],
    ["تلگرام", "https://t.me/aroman_perfume"],
    ["حریم خصوصی", `${BASE}/privacy`],
  ]);
  assert.deepEqual(page.problems, []);
});

test("a saved perfume changes without asking for the number again", async () => {
  const page = await visit("/make");
  await keepNew(page);
  const code = await words(page, ".code");
  await page.goto(BASE);
  await page.getByRole("link", { name: "عوضش کنم" }).waitFor();
  assert.match(await title(page), /باران پیش ماست/u);
  await page.getByRole("link", { name: "عوضش کنم" }).click();
  await at(page, "/make");
  await note(page, "نعناع").click();
  await page.getByRole("button", { name: "نگهش دار" }).click();
  await at(page, "/card");
  assert.match(await title(page), /تغییرش رو هم نگه داشتیم/u);
  assert.equal(await words(page, ".code"), code);
  assert.match(await words(await visit(`/c/${code}`)), /نعناع/u);
  assert.deepEqual(page.problems, []);
});

test("a ticket the server does not know leads back to the number", async () => {
  const ticket = { code: "ARM-22222", token: "A".repeat(43) };
  const page = await visit("/make", { store: perfume({ ticket }) });
  await page.getByRole("button", { name: "نگهش دار" }).click();
  await at(page, "/save");
  assert.match(await title(page), /شماره‌ت رو بده/u);
  assert.equal((await stored(page)).ticket, null);
});

test("no name: a toast asks for it, and it never overflows the label", async () => {
  const page = await visit("/make", { height: 664 });
  await page.getByRole("button", { name: "نگهش دار" }).click();
  assert.match(await words(page, "#hint"), /اول اسمش رو روی شیشه بنویس/u);
  assert.equal(await focusedId(page), "perfume-name");
  assert.ok(await reachable(name(page)));
  await page.keyboard.type("خاطرات تابستون گرم");
  assert.equal([...(await name(page).inputValue())].length, 14);
  assert.match(await words(page, "#hint"), /جای اسم پر شد/u);
  assert.ok(await name(page).evaluate((input) => input.scrollWidth <= input.clientWidth + 1));
});

test("samples start a perfume, and never lose one", async () => {
  const page = await visit("/");
  await page.getByRole("button", { name: "با یلدا شروع کن" }).click();
  await at(page, "/make");
  assert.match(await title(page), /نارنگی[\s\S]*رز[\s\S]*بخور/u);
  assert.equal(await page.locator("#toast").count(), 0);
  await name(page).fill("من");
  await note(page, "نعناع").click();
  await page.locator(".wm").click();
  await at(page, "/");
  await page.getByRole("button", { name: "با خونه شروع کن" }).click();
  await at(page, "/make");
  assert.match(await title(page), /گریپ‌فروت/u);
  assert.equal(await name(page).inputValue(), "من");
  await page.locator("#toast button").click();
  assert.match(await title(page), /نعناع[\s\S]*رز[\s\S]*بخور/u);
  assert.equal(await page.locator("#toast").count(), 0);
});

test("the invitation to write a name comes by itself and leaves", async () => {
  const page = await visit("/");
  await page.locator("#hint").click();
  assert.equal(await focusedId(page), "perfume-name");
  await page.keyboard.type("مهر");
  assert.match(await words(page, "#hint"), /۳ از ۱۴/u);
  await page.evaluate(() => document.activeElement.blur());
  await page.locator("#hint").waitFor({ state: "detached" });

  const other = await visit("/");
  await other.locator("#hint").waitFor();
  await other.evaluate(() => scrollTo(0, 1500));
  await other.locator("#hint").waitFor({ state: "detached" });
});

test("the layer in the bottle follows the amount", async () => {
  const page = await visit("/make");
  await page.locator("#stage:not(.waiting)").waitFor();
  /** Counts yellow pixels in one column through the bottle. */
  const lemon = async () => {
    await page.waitForTimeout(600);
    return page.evaluate(() => {
      const canvas = document.querySelector("#stage canvas");
      const context = canvas.getContext("2d");
      const x = Math.round((canvas.width * 5.4) / 7);
      let count = 0;
      for (let y = 2.1; y < 3.7; y += 0.01) {
        const [r, g, b, a] = context.getImageData(x, Math.round((canvas.height * y) / 8.5), 1, 1).data;
        const [red, green, blue] = [[r, 240], [g, 238], [b, 239]].map(([v, page]) => page + ((v - page) * a) / 255);
        if (green > blue + 45 && red - green < 45) count++;
      }
      return count;
    });
  };
  const ordinary = await lemon();
  await amount(page, "high").click();
  const much = await lemon();
  await amount(page, "low").click();
  const little = await lemon();
  assert.ok(much > ordinary + 8 && little < ordinary - 8, `${little} < ${ordinary} < ${much}`);
});

test("coming back: unfinished perfume, start over, undo", async () => {
  const page = await visit("/", { height: 664 });
  await name(page).fill("یلدا");
  await page.reload();
  await page.getByRole("link", { name: "ادامه‌ش بدم" }).first().waitFor();
  assert.match(await title(page), /یلدا هنوز تموم نشده/u);
  assert.ok(await reachable(main(page)));
  await page.getByRole("button", { name: "یکی دیگه از اول بسازم" }).click();
  await at(page, "/make");
  assert.equal(await name(page).inputValue(), "");
  await page.locator("#toast button").click();
  assert.equal(await name(page).inputValue(), "یلدا");
});

test("quiz: refresh, back, dislike, result, use", async () => {
  const page = await visit("/quiz");
  await answerAll(page, ["rain-garden", "fruit-shop", "cool-morning"]);
  assert.equal(await page.locator(".prog .on").count(), 3);
  await page.reload();
  await page.locator(".count").waitFor();
  assert.match(await words(page, ".count"), /۴ از ۷/u);
  await page.goto(BASE);
  await page.getByRole("link", { name: "ادامه‌ش بدم" }).first().click();
  await at(page, "/quiz");
  await page.getByRole("button", { name: "قبلی" }).click();
  assert.equal(await picture(page, "cool-morning").getAttribute("aria-checked"), "true");
  await answerAll(page, ["cool-morning", "plain-tea", "work", "clean-skin"]);
  assert.match(await words(page, ".count"), /۷ از ۷/u);
  await picture(page, "flowers").click();
  assert.match(await words(page, ".say"), /گل توش نمی‌ذاریم/u);
  await at(page, "/quiz/result");
  assert.match(await words(page), /بوی گل نداره/u);
  const notes = await page.locator(".three dd").allInnerTexts();
  assert.equal(notes.length, 3);
  await page.getByRole("button", { name: "با همینا عطرم رو بسازم" }).click();
  await at(page, "/make");
  for (const each of notes) assert.ok((await title(page)).includes(each));
  assert.deepEqual(page.problems, []);
});

test("quiz: the last question can be skipped, and the quiz retaken", async () => {
  const page = await visit("/quiz");
  await answerAll(page, Object.values(SIX));
  await page.getByRole("button", { name: "ردش کن" }).click();
  await at(page, "/quiz/result");
  await page.getByRole("button", { name: "دوباره آزمون بدم" }).click();
  await at(page, "/quiz");
  assert.match(await words(page, ".count"), /۱ از ۷/u);
});

test("offline: nothing is lost and a second try works", async () => {
  const page = await visit("/make");
  await name(page).fill("باران");
  await page.getByRole("button", { name: "نگهش دار" }).click();
  await at(page, "/save");
  const digits = uniquePhone();
  await page.locator("[name=phone]").fill(digits);
  await page.context().setOffline(true);
  await page.getByRole("button", { name: "نگهش دار" }).click();
  await page.locator(".why").waitFor();
  assert.match(await words(page), /هنوز نگهش نداشتیم[\s\S]*باران[\s\S]*مرورگر مونده/u);
  assert.match(await page.locator("[name=phone]").inputValue(), /^۰۹۱۲/u);
  assert.equal((await stored(page)).saved, false);
  await page.getByRole("button", { name: "دوباره امتحان کن" }).click();
  await page.waitForTimeout(200);
  assert.match(await title(page), /هنوز/u);
  await page.context().setOffline(false);
  await page.waitForFunction(() => /وصل شدی/u.test(document.querySelector(".why")?.textContent ?? ""));
  await page.getByRole("button", { name: "دوباره امتحان کن" }).click();
  await at(page, "/card");

  await page.goto(`${BASE}/make`);
  await note(page, "نعناع").click();
  // The next screen is already in the browser, as it is after a normal visit.
  await page.route("**/api/perfumes/*", (route) => route.abort());
  await page.getByRole("button", { name: "نگهش دار" }).click();
  await at(page, "/save");
  assert.match(await title(page), /هنوز/u);
  assert.equal(await page.locator("[name=phone]").count(), 0, "the number is not asked for again");
  await page.unroute("**/api/perfumes/*");
  await page.getByRole("button", { name: "دوباره امتحان کن" }).click();
  await at(page, "/card");
  assert.match(await title(page), /تغییرش رو هم نگه داشتیم/u);
});

test("a server that is down or busy says so and keeps the perfume", async () => {
  for (const [status, expected] of [[503, /مشکلی سمت ما/u], [429, /خیلی شلوغه/u]]) {
    const page = await visit("/save", { store: perfume() });
    await page.route("**/api/perfumes", (route) => route.fulfill({ status, json: { code: "X" } }));
    await page.locator("[name=phone]").fill("09121234567");
    await page.getByRole("button", { name: "نگهش دار" }).click();
    await page.locator(".why").waitFor();
    assert.match(await words(page), expected);
    assert.equal((await stored(page)).name, "باران");
  }
});

test("pages that need something first lead to where it starts", async () => {
  await at(await visit("/card"), "/make");
  await at(await visit("/save"), "/make");
  await at(await visit("/quiz/result"), "/quiz");
  await at(await visit("/scent-quest"), "/quiz");
  assert.match(await words(await visit("/scent-quest/result/forest-shadow")), /سایه‌روشنِ جنگل[\s\S]*آزمون خودم رو بدم/u);
  assert.match(await words(await visit("/c/ARM-22222")), /این کارت باز نشد/u);
  assert.match(await words(await visit("/nowhere")), /این صفحه رو پیدا نکردیم/u);
});

test("search finds notes anywhere", async () => {
  const page = await visit("/make");
  const search = page.getByRole("searchbox");
  await search.fill("وانيل");
  assert.match(await words(page, ".fams"), /وانیل\s*آخرش/u);
  await page.locator(".notes button").first().click();
  assert.match(await title(page), /آخرش وانیل/u);
  assert.equal(await clause(page, 2).getAttribute("aria-expanded"), "true");
  assert.equal(await search.inputValue(), "");
  await search.fill("گلی");
  assert.ok((await page.locator(".notes button").count()) >= 5);
  await search.fill("عود");
  assert.match(await words(page, ".fams"), /هنوز نداریم/u);
  await search.press("Escape");
  assert.ok((await page.locator(".fam").count()) > 1);
});

test("amount: drag and arrow keys", async () => {
  const page = await visit("/make");
  const centre = async (value) => {
    const box = await amount(page, value).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const [low, mid, high] = [await centre("low"), await centre("mid"), await centre("high")];
  await page.mouse.move(...low);
  await page.mouse.down();
  await page.mouse.move(...mid);
  await page.mouse.move(...high, { steps: 4 });
  await page.mouse.up();
  assert.equal((await stored(page)).amounts.top, "high");
  await amount(page, "high").focus();
  await page.keyboard.press("ArrowRight");
  assert.equal((await stored(page)).amounts.top, "mid");
});

test("advice can be declined, and stays quiet", async () => {
  const page = await visit("/make");
  await clause(page, 1).click();
  await amount(page, "low").click();
  await clause(page, 2).click();
  await amount(page, "high").click();
  await page.waitForTimeout(150);
  const [control, tip] = [await page.locator(".pip").boundingBox(), await page.locator(".tip").boundingBox()];
  assert.ok(control.y > 0 && control.y + control.height <= tip.y, "the advice covers the dropper");
  await page.getByRole("button", { name: "همین خوبه" }).click();
  assert.equal(await page.locator(".tip").count(), 0);
  await page.reload();
  await clause(page, 0).waitFor();
  assert.equal(await page.locator(".tip").count(), 0);
  await name(page).fill("من");
  await page.getByRole("button", { name: "نگهش دار" }).click();
  await at(page, "/save");
});

test("the main button is within reach on phones", async () => {
  for (const [width, height] of [[360, 640], [390, 664], [375, 667], [412, 780]]) {
    const size = `${width}x${height}`;
    const page = await visit("/", { width, height });
    const dock = page.locator(".dock");
    assert.ok(await reachable(main(page)), `home ${size}`);
    assert.ok(await reachable(page.locator(".help")), `help ${size}`);
    assert.ok(await dock.evaluate((element) => element.inert));
    await page.evaluate(() => scrollTo(0, 1500));
    await page.waitForFunction(() => !document.querySelector(".dock").inert);
    assert.ok(await reachable(dock.locator(".btn")), `dock ${size}`);
    await page.evaluate(() => scrollTo(0, 90_000));
    await page.waitForFunction(() => document.querySelector(".dock").inert);
    await page.goto(`${BASE}/make`);
    assert.ok(await reachable(page.getByRole("button", { name: "نگهش دار" })), `make ${size}`);

    const card = await visit("/card", {
      width,
      height,
      store: perfume({ saved: true, ticket: { code: "ARM-22222", token: "A".repeat(43) } }),
    });
    const download = card.getByRole("button", { name: "دانلود" });
    await download.waitFor();
    assert.ok(await reachable(download), `card ${size}`);
    if (height > 650) {
      const result = await visit("/quiz/result", { width, height, store: quizAt(7, SIX) });
      assert.ok(await reachable(main(result)), `result ${size}`);
    }
  }
});

test("keyboard only", async () => {
  const page = await visit("/make", { width: 1280, height: 800 });
  await clause(page, 1).focus();
  await page.keyboard.press("Enter");
  assert.equal(await clause(page, 1).getAttribute("aria-expanded"), "true");
  await note(page, "رز").focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  assert.match(await title(page), /یاس/u);
});

for (const [what, missing] of [
  ["a worker", { worker: true }],
  ["a worker and WebGL", { worker: true, webgl: true }],
]) {
  test(`without ${what} the bottle is still drawn`, async () => {
    const page = await visit("/", {
      script: ({ worker, webgl }) => {
        if (worker) delete globalThis.Worker;
        if (!webgl) return;
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function getContext(type, ...rest) {
          return type === "webgl" ? null : original.call(this, type, ...rest);
        };
      },
      scriptValue: missing,
    });
    await page.locator("#stage:not(.waiting)").waitFor();
    await page.waitForFunction(() => {
      const canvas = document.querySelector("#stage canvas");
      const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
      let count = 0;
      for (let i = 0; i < data.length; i += 400) if (data[i] - data[i + 2] > 60) count++;
      return count > 50;
    });
    assert.deepEqual(page.problems, []);
  });
}

/** Stands in for the Telegram app: keeps what the page asks of it. */
const telegramApp = () => {
  window.asked = [];
  window.TelegramWebviewProxy = {
    postEvent: (event, data) => window.asked.push([event, JSON.parse(data)]),
  };
};
const asked = (page, event) =>
  page.evaluate((wanted) => window.asked.filter(([name]) => name === wanted).map(([, data]) => data), event);
const telegramSays = (page, event, data) =>
  page.evaluate(([name, value]) => window.Telegram.WebView.receiveEvent(name, value), [event, data]);
const LAUNCH = "#tgWebAppData=user%3Dsecret-user%26hash%3Dabc&tgWebAppVersion=8.0&tgWebAppPlatform=android";

test("Telegram: home to card, its own back button, sharing and the picture", async () => {
  const page = await visit("/mini/telegram", { script: telegramApp });
  const requests = [];
  page.on("request", (request) => requests.push(request.url() + (request.postData() ?? "")));
  await page.goto(`${BASE}/mini/telegram${LAUNCH}`);
  await page.reload();
  await page.locator("h1").first().waitFor();
  await page.waitForFunction(() => window.asked.length > 0);
  for (const event of ["web_app_ready", "web_app_expand"]) assert.equal((await asked(page, event)).length, 1, event);
  assert.deepEqual(await asked(page, "web_app_setup_swipe_behavior"), [{ allow_vertical_swipe: false }]);
  assert.deepEqual((await asked(page, "web_app_setup_back_button")).at(-1), { is_visible: false });

  await main(page).click();
  await at(page, "/mini/telegram/make");
  assert.deepEqual((await asked(page, "web_app_setup_back_button")).at(-1), { is_visible: true });
  await name(page).fill("باران");
  await page.getByRole("button", { name: "نگهش دار" }).click();
  await at(page, "/mini/telegram/save");
  if (BOT) await page.getByRole("button", { name: "یه شمارهٔ دیگه می‌نویسم" }).click();
  await page.locator("[name=phone]").fill(uniquePhone());
  await page.getByRole("button", { name: "نگهش دار" }).click();
  await at(page, "/mini/telegram/card");
  const { code } = (await stored(page)).ticket;

  await page.getByRole("button", { name: "بفرستش" }).click();
  const [{ path_full: share }] = await asked(page, "web_app_open_tg_link");
  assert.ok(share.startsWith("/share/url?url=") && !share.includes("+"), share);
  const shared = new URL(share, "https://t.me").searchParams;
  assert.ok(shared.get("url").endsWith(BOT ? `t.me/${BOT.name}?startapp=${code}` : `/c/${code}`));
  assert.equal(shared.get("text"), "«باران». خودم ساختمش.");

  await page.getByRole("radio", { name: "پست" }).click();
  await page.locator(".story.post img").waitFor();
  await page.getByRole("button", { name: "دانلود پست" }).click();
  const [{ url }] = await asked(page, "web_app_open_link");
  assert.ok(url.endsWith(`/c/${code}/picture?shape=post`), url);

  await telegramSays(page, "back_button_pressed");
  await at(page, "/mini/telegram/make");
  await telegramSays(page, "back_button_pressed");
  await at(page, "/mini/telegram");
  assert.deepEqual((await asked(page, "web_app_setup_back_button")).at(-1), { is_visible: false });
  const told = requests.filter((request) => request.includes("secret-user"));
  assert.deepEqual(told.map((request) => /\/api\/[a-z]+/u.exec(request)?.[0]), BOT ? ["/api/perfumes"] : [], "who opened it goes nowhere else");
  assert.deepEqual(page.problems, []);

  const browserPage = await visit(new URL(url).pathname + new URL(url).search);
  const [file] = await Promise.all([
    browserPage.waitForEvent("download"),
    browserPage.getByRole("button", { name: "دانلود پست" }).click(),
  ]);
  assert.equal(file.suggestedFilename(), `aroman-${code}-post.jpg`);
  assert.deepEqual(browserPage.problems, []);
});

test("Telegram: back goes through the quiz, links leave through the app, edges are kept clear", async () => {
  const page = await visit("/mini/telegram", { script: telegramApp });
  await page.locator(".help").click();
  await at(page, "/mini/telegram/quiz");
  await answerAll(page, [SIX.place, SIX.shop]);
  assert.match(await words(page), /سؤال ۳ از ۷/u);
  await telegramSays(page, "back_button_pressed");
  await page.getByText("سؤال ۲ از ۷").waitFor();
  await telegramSays(page, "back_button_pressed");
  await page.getByText("سؤال ۱ از ۷").waitFor();
  await telegramSays(page, "back_button_pressed");
  await at(page, "/mini/telegram");

  await page.getByRole("link", { name: "تلگرام" }).click();
  await page.getByRole("link", { name: "اینستاگرام" }).click();
  assert.deepEqual(await asked(page, "web_app_open_tg_link"), [{ path_full: "/aroman_perfume" }]);
  assert.match((await asked(page, "web_app_open_link"))[0].url, /^https:\/\/www\.instagram\.com\//u);

  const space = () => page.evaluate(() => getComputedStyle(document.querySelector(".dock")).paddingBottom);
  assert.equal(await space(), "16px");
  await telegramSays(page, "safe_area_changed", { top: 0, bottom: 34, left: 0, right: 0 });
  assert.equal(await space(), "34px");
  assert.deepEqual(page.problems, []);
});

test("Telegram: a retaken quiz leaves no dead step behind", async () => {
  const page = await visit("/mini/telegram", { script: telegramApp, store: quizAt(7, SIX) });
  await page.goto(`${BASE}/mini/telegram/quiz/result`);
  await page.getByRole("button", { name: "دوباره آزمون بدم" }).click();
  await at(page, "/mini/telegram/quiz");
  await telegramSays(page, "back_button_pressed");
  await at(page, "/mini/telegram");
});

/** Telegram's web client: another site that shows the Mini App in a frame. */
async function framed(client, path, { script } = {}) {
  const page = await visit("/privacy", { script });
  await page.route(`${client}/**`, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<h1>client</h1><script>
        window.asked = [];
        addEventListener("message", ({ data }) => { const { eventType, eventData } = JSON.parse(data); asked.push([eventType, eventData]); });
        window.say = (eventType, eventData) => document.querySelector("iframe").contentWindow.postMessage(JSON.stringify({ eventType, eventData }), "*");
      </script><iframe src="${BASE}${path}" style="width:390px;height:700px;border:0"></iframe>`,
    }),
  );
  await page.goto(`${client}/`);
  const app = page.frames().find((frame) => frame.parentFrame());
  await app.locator("h1").first().waitFor();
  return { page, app };
}

test("Telegram on the web: works in its frame, even where the browser keeps storage shut", async () => {
  const { page, app } = await framed("https://web.telegram.org", `/mini/telegram${LAUNCH}`, {
    script: () => {
      if (window.parent === window) return;
      Object.defineProperty(window, "localStorage", { get() { throw new Error("storage is shut"); } });
    },
  });
  await page.waitForFunction(() => window.asked.some(([event]) => event === "web_app_ready"));
  const entries = await page.evaluate(() => window.history.length);
  await app.locator("main .btn").first().click();
  await app.waitForURL(`${BASE}/mini/telegram/make`);
  await app.locator("#perfume-name").fill("باران");
  assert.deepEqual((await asked(page, "web_app_setup_back_button")).at(-1), { is_visible: true });
  await page.evaluate(() => window.say("back_button_pressed"));
  await app.waitForURL(`${BASE}/mini/telegram`);
  assert.equal(await page.evaluate(() => window.history.length), entries, "the client's own history is left alone");
  assert.equal(await app.locator("#perfume-name").inputValue(), "باران");
});

test("Telegram's address in an ordinary browser: the same screens", async () => {
  const page = await visit("/mini/telegram");
  await main(page).click();
  await at(page, "/mini/telegram/make");
  await name(page).fill("باران");
  await page.getByRole("button", { name: "نگهش دار" }).click();
  await at(page, "/mini/telegram/save");
  await page.locator("[name=phone]").fill(uniquePhone());
  await page.getByRole("button", { name: "نگهش دار" }).click();
  await at(page, "/mini/telegram/card");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "دانلود استوری" }).click(),
  ]);
  assert.match(file.suggestedFilename(), /-story\.jpg$/u);
  assert.deepEqual(page.problems, []);
});

if (BOT) {
  const key = createHmac("sha256", "WebAppData").update(BOT.token).digest();
  /** Signs the way Telegram does. */
  const sign = (values, signingKey = key) => {
    const text = Object.keys(values).sort().map((field) => `${field}=${values[field]}`).join("\n");
    return new URLSearchParams({ ...values, hash: createHmac("sha256", signingKey).update(text).digest("hex") }).toString();
  };
  const now = () => String(Math.floor(Date.now() / 1000));
  let lastAccount = Date.now() * 100;
  /** The link Telegram opens the page with. */
  const launchOf = (account, { version = "8.0", start = "" } = {}) => {
    const data = sign({ auth_date: now(), user: JSON.stringify({ id: account, first_name: "بهار" }), ...(start && { start_param: start }) });
    const search = start ? `?tgWebAppStartParam=${start}` : "";
    return `/mini/telegram${search}#tgWebAppData=${encodeURIComponent(data)}&tgWebAppVersion=${version}&tgWebAppPlatform=android`;
  };
  const contactOf = (account, phone, signingKey) =>
    sign({ auth_date: now(), contact: JSON.stringify({ user_id: account, first_name: "بهار", phone_number: phone }) }, signingKey);

  /** Telegram, with somebody who answers its question about the number. */
  const answering = ({ status, contact, emptyTurns }) => {
    window.asked = [];
    let turn = 0;
    const say = (event, data) => setTimeout(() => window.Telegram.WebView.receiveEvent(event, data), 30);
    window.TelegramWebviewProxy = {
      postEvent: (event, text) => {
        const data = JSON.parse(text);
        window.asked.push([event, data]);
        if (event === "web_app_request_phone") say("phone_requested", { status });
        if (event === "web_app_invoke_custom_method") {
          say("custom_method_invoked", { req_id: "somebody else's", result: "wrong" });
          say("custom_method_invoked", { req_id: data.req_id, result: turn++ < emptyTurns ? "" : contact });
        }
      },
    };
  };
  const bot = (path, body, botKey = BOT.key) =>
    globalThis.fetch(`${BASE}/api/bot/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${botKey}` },
      body: JSON.stringify(body),
    });
  const kept = async (account) => (await (await bot("perfumes", { accounts: [account] })).json()).perfumes;

  const toSave = async (launch, scriptValue) => {
    const page = await visit(launch, { script: answering, scriptValue });
    await main(page).click();
    await at(page, "/mini/telegram/make");
    await name(page).fill("باران");
    await page.getByRole("button", { name: "نگهش دار" }).click();
    await at(page, "/mini/telegram/save");
    return page;
  };
  const oneTap = (page) => page.getByRole("button", { name: "با شمارهٔ تلگرامم نگهش دار" });

  for (const [client, wrap] of [["the phone apps", (text) => text], ["macOS, which adds quotes", (text) => JSON.stringify(text)]]) {
    test(`Telegram: one tap keeps the perfume, in ${client}`, async () => {
      const account = (lastAccount += 1);
      const phone = `98${uniquePhone().slice(1)}`;
      const page = await toSave(launchOf(account), { status: "sent", contact: wrap(contactOf(account, phone)), emptyTurns: 2 });
      assert.equal(await page.locator("[name=phone]").count(), 0);
      assert.match(await words(page), /توی تلگرام یا با پیامک خبرت کنیم/u);
      await oneTap(page).click();
      await at(page, "/mini/telegram/card");
      const { code } = (await stored(page)).ticket;
      assert.equal((await asked(page, "web_app_invoke_custom_method")).length, 3);
      assert.deepEqual((await asked(page, "web_app_trigger_haptic_feedback")).at(-1), { type: "notification", notification_type: "success" });

      await page.getByRole("button", { name: "بفرستش" }).click();
      const [{ path_full: share }] = await asked(page, "web_app_open_tg_link");
      assert.equal(new URL(share, "https://t.me").searchParams.get("url"), `https://t.me/${BOT.name}?startapp=${code}`);

      assert.deepEqual(await kept(account), [{ account, code, name: "باران", notes: "لیمو، رز، سدر" }]);
      assert.equal((await bot("forget", { account })).status, 200);
      assert.deepEqual(await kept(account), []);
      assert.deepEqual(page.problems, []);
    });
  }

  test("Telegram: saying no changes nothing, and another number can be typed", async () => {
    const account = (lastAccount += 1);
    const page = await toSave(launchOf(account), { status: "cancelled" });
    await oneTap(page).click();
    await page.waitForFunction(() => window.asked.some(([event]) => event === "web_app_request_phone"));
    await page.waitForTimeout(150);
    assert.ok(await oneTap(page).isEnabled());
    await page.getByRole("button", { name: "یه شمارهٔ دیگه می‌نویسم" }).click();
    await page.locator("[name=phone]").fill(uniquePhone());
    await page.getByRole("button", { name: "نگهش دار", exact: true }).click();
    await at(page, "/mini/telegram/card");
    assert.equal((await kept(account)).length, 1, "the bot knows whose it is without the number");
  });

  for (const [what, contact, words_] of [
    ["a foreign number", (account) => contactOf(account, "4915112345678"), /ایرانی نیست/u],
    ["a forged number", (account) => contactOf(account, "989120000000", globalThis.Buffer.alloc(32, 1)), /از تلگرام نرسید/u],
  ]) {
    test(`Telegram: ${what} is not taken, and the person can type one`, async () => {
      const account = (lastAccount += 1);
      const page = await toSave(launchOf(account), { status: "sent", contact: contact(account), emptyTurns: 0 });
      await oneTap(page).click();
      await page.locator("#phone-mistake").getByText(words_).waitFor();
      assert.deepEqual(await kept(account), []);
      await page.locator("[name=phone]").fill(uniquePhone());
      await page.getByRole("button", { name: "نگهش دار", exact: true }).click();
      await at(page, "/mini/telegram/card");
    });
  }

  test("Telegram: an old version types the number", async () => {
    const page = await toSave(launchOf((lastAccount += 1), { version: "6.7" }), { status: "sent" });
    assert.equal(await oneTap(page).count(), 0);
    assert.equal(await page.locator("[name=phone]").count(), 1);
  });

  test("Telegram: a friend's link opens their card, and back leads home", async () => {
    const owner = await toSave(launchOf((lastAccount += 1)), { status: "cancelled" });
    await owner.getByRole("button", { name: "یه شمارهٔ دیگه می‌نویسم" }).click();
    await owner.locator("[name=phone]").fill(uniquePhone());
    await owner.getByRole("button", { name: "نگهش دار", exact: true }).click();
    await at(owner, "/mini/telegram/card");
    const { code } = (await stored(owner)).ticket;

    const friend = await visit(launchOf((lastAccount += 1), { start: code }), { script: telegramApp });
    await at(friend, `/mini/telegram/c/${code}`);
    assert.match(await words(friend), /یکی از دوستات اینو ساخته/u);
    await telegramSays(friend, "back_button_pressed");
    await at(friend, "/mini/telegram");
    await friend.waitForTimeout(300);
    assert.equal(new URL(friend.url()).pathname, "/mini/telegram", "the card does not open again");
    await main(friend).click();
    await at(friend, "/mini/telegram/make");
    assert.deepEqual(friend.problems, []);

    const lost = await visit(launchOf((lastAccount += 1), { start: "ARM-22222" }), { script: telegramApp });
    await at(lost, "/mini/telegram/c/ARM-22222");
    assert.equal(await title(lost), "این کارت باز نشد.");
  });

  test("the bot's addresses answer only to the bot", async () => {
    assert.equal((await bot("perfumes", { accounts: [1] }, "x".repeat(48))).status, 401);
    assert.equal((await bot("forget", { account: 1 }, "")).status, 401);
    for (const accounts of ["1", ["1"], [0], [1.5], Array(101).fill(1), undefined]) {
      assert.equal((await bot("perfumes", { accounts })).status, 400, JSON.stringify(accounts));
    }
    assert.deepEqual(await (await bot("perfumes", { accounts: [] })).json(), { perfumes: [] });
  });
} else {
  test("without a bot, its addresses do not exist and Telegram asks for a typed number", async () => {
    for (const path of ["perfumes", "forget"]) {
      const answer = await globalThis.fetch(`${BASE}/api/bot/${path}`, { method: "POST", headers: { Authorization: "Bearer " }, body: "{}" });
      assert.equal(answer.status, 404);
    }
  });
}

for (const [width, height] of [[320, 568], [360, 740], [768, 1024], [1024, 768], [1200, 800], [1280, 720], [1920, 1080]]) {
  test(`everything fits ${width}x${height}`, async () => {
    const heavy = { name: "خاطرات بارون", amounts: { top: "low", heart: "low", base: "high" } };
    const saved = { ...heavy, saved: true, ticket: { code: "ARM-22222", token: "A".repeat(43) } };
    for (const [path, store] of [
      ["/", {}],
      ["/", perfume(heavy)],
      ["/", perfume(saved)],
      ["/quiz", {}],
      ["/quiz", quizAt(6, SIX)],
      ["/quiz/result", quizAt(7, SIX)],
      ["/make", perfume(heavy)],
      ["/save", perfume(heavy)],
      ["/card", perfume(saved)],
      ["/scent-quest/result/sweet-memory", {}],
      ["/scent-quest/result/forest-shadow", {}],
      ["/c/ARM-22222", {}],
      ["/privacy", {}],
    ]) {
      const page = await visit(path, { width, height, store });
      await page.waitForLoadState("load");
      const bad = await page.evaluate(() => {
        const found = [];
        const page = document.documentElement.clientWidth;
        const contents = (element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          return range.getBoundingClientRect();
        };
        if (document.documentElement.scrollWidth > page) found.push("page is wider than the window");
        for (const element of document.querySelectorAll(
          "main h1, main p, main button, main a, main dd, .top > *, #hint b, #toast p, .fam > span",
        )) {
          if (element.closest(".row, [inert]")) continue;
          const box = contents(element);
          if (box.width && (box.left < -1 || box.right > page + 1)) found.push(`cut: ${element.textContent.slice(0, 20)}`);
        }
        const stage = document.querySelector("#stage")?.getBoundingClientRect();
        const heading = document.querySelector("main h1");
        if (stage && heading && innerWidth >= 900 && contents(heading).left < stage.left + stage.width * 0.88) {
          found.push("title over bottle");
        }
        for (const element of document.querySelectorAll("main button, main a, .top a, .top button")) {
          if (element.closest("p, [inert]")) continue;
          const box = element.getBoundingClientRect();
          if (box.width && box.height < 47.5) found.push(`small target: ${element.textContent.slice(0, 20)} ${box.height}`);
        }
        return found;
      });
      assert.deepEqual(bad, [], path);
      await page.close();
    }
  });
}

const queue = cases.filter(({ name: label }) => label.includes(filter)).filter((_, index) => index % parts === part);
let failed = 0;
await Promise.all(
  [0, 1].map(async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const contexts = [];
      try {
        await opened.run(contexts, next.run);
        console_.log("ok  ", next.name);
      } catch (error) {
        failed += 1;
        console_.log("FAIL", next.name, "|", String(error.message).split("\n").slice(0, 6).join(" | ").slice(0, 700));
      }
      await Promise.all(contexts.map((context) => context.close()));
    }
  }),
);
await browser.close();
console_.log(failed ? `${failed} FAILED` : "ALL OK");
process.exitCode = failed ? 1 : 0;
