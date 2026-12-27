"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { liquidOf } from "@/lib/bottle/colour";
import { buzz, telegramApp } from "@/lib/mini-app/telegram";
import { savePerfume, updatePerfume, type SaveOutcome } from "@/lib/perfume/client-api";
import { cleanName } from "@/lib/perfume/model";
import { studio, useStudio } from "@/lib/perfume/store";
import { latinDigits, persianDigits, phoneDigits, phoneProblem } from "@/lib/perfume/words";
import { sharedValue } from "@/lib/shared-value";
import { ScreenLink, useGo } from "./navigation";
import { useScene } from "./scene";
import { TopBar, TopLink } from "./shell";

type Problem = Extract<SaveOutcome["kind"], "offline" | "failed" | "too-many">;

/** What happened to the last attempt, so the next screen can speak about it. */
export const lastSave = sharedValue<{ problem: Problem | null; changed: boolean }>({ problem: null, changed: false });

/** The perfume is still only in this browser, and this says why. */
function explain(problem: Problem, name: string, reconnected: boolean): ReactNode {
  if (problem === "offline") {
    return reconnected
      ? "وصل شدی. دکمه رو بزن که نگهش داریم."
      : `اینترنتت قطع شده. «${name}» توی همین مرورگر مونده و چیزی ازش کم نشده. وصل که شدی، دوباره بزن.`;
  }
  if (problem === "too-many") {
    return `الان خیلی شلوغه. «${name}» توی همین مرورگر مونده و چیزی ازش کم نشده. ده دقیقهٔ دیگه دوباره بزن.`;
  }
  return `یه مشکلی سمت ما پیش اومد. «${name}» توی همین مرورگر مونده و چیزی ازش کم نشده. یه کم دیگه دوباره بزن.`;
}

export function SaveScreen() {
  const { ready, draft } = useStudio();
  const go = useGo();
  const { problem } = lastSave.use();
  const [phone, setPhone] = useState("");
  const [mistake, setMistake] = useState("");
  const [saving, setSaving] = useState(false);
  /** Inside Telegram the number comes with one tap, unless somebody wants another one. */
  const app = telegramApp.use();
  const askPhone = app?.askPhone ?? null;
  const [typing, setTyping] = useState(false);
  const oneTap = askPhone !== null && !typing && !draft.ticket;
  const [reconnected, setReconnected] = useState(false);
  const asked = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const name = cleanName(draft.name);
  const stuck = problem !== null;
  const waiting = stuck && !(problem === "offline" && reconnected);

  useScene({ screen: "save", liquid: liquidOf(draft), name: draft.name, dimmed: waiting, layout: String(stuck) });

  useEffect(() => {
    if (ready && !name) go.instead("/make");
  }, [ready, name, go]);

  useEffect(() => {
    const onOnline = () => setReconnected(true);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("online", onOnline);
      lastSave.set({ ...lastSave.get(), problem: null });
    };
  }, []);

  const typeInstead = (reason = "") => {
    asked.current += 1;
    setTyping(true);
    setMistake(reason);
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  };

  const finish = (outcome: SaveOutcome) => {
    if (outcome.kind === "saved") {
      buzz("done");
      studio.markSaved(draft, outcome);
      lastSave.set({ problem: null, changed: draft.ticket !== null });
      go.instead("/card");
    } else if (outcome.kind === "unknown") {
      studio.forgetTicket();
      lastSave.set({ problem: null, changed: false });
    } else if (outcome.kind === "unconfirmed") {
      typeInstead("شماره‌ت از تلگرام نرسید. همین‌جا بنویسش.");
    } else if (outcome.kind === "bad-phone") {
      typeInstead(
        oneTap
          ? "شمارهٔ تلگرامت ایرانی نیست و پیامکمون بهش نمی‌رسه. یه شمارهٔ ایرانی بنویس."
          : "این شماره درست نیست. یه نگاه دیگه بهش بنداز.",
      );
    } else {
      setReconnected(false);
      lastSave.set({ problem: outcome.kind, changed: false });
      requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
    }
  };

  const keepWithTelegram = async (website: string) => {
    const turn = ++asked.current;
    // Meanwhile they may have pressed again, or chosen to type a number.
    const current = () => turn === asked.current;
    const answer = await askPhone?.(() => current() && setSaving(true));
    if (!answer || answer === "refused" || !current()) return;
    finish(answer === "lost" ? { kind: "unconfirmed" } : await savePerfume(draft, answer, website));
    setSaving(false);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    const wrong = draft.ticket || oneTap ? "" : phoneProblem(phone, name);
    if (wrong) {
      setMistake(wrong);
      input.current?.focus({ preventScroll: true });
      return;
    }

    const website = String(new FormData(event.currentTarget).get("website") ?? "");
    if (oneTap) return keepWithTelegram(website);
    setSaving(true);
    if (draft.ticket) finish(await updatePerfume(draft));
    else finish(await savePerfume(draft, { phone: phoneDigits(phone) }, website));
    setSaving(false);
  };

  return (
    <>
      <TopBar><TopLink href="/make">عوضش کنم</TopLink></TopBar>
      <main className="flow save">
        {ready && name && (
          <form noValidate onSubmit={(event) => void submit(event)}>
            <h1 ref={heading} tabIndex={-1}>
              {stuck ? "هنوز نگهش نداشتیم." : draft.ticket ? <><q>{name}</q> رو نگه داریم؟</> : <>شماره‌ت رو بده که <q>{name}</q> برات بمونه.</>}
            </h1>
            {stuck && <p className="why" role="alert">{explain(problem, name, reconnected)}</p>}

            {!draft.ticket && !oneTap && (
              <>
                <label className={`fld${mistake ? " bad" : ""}`}>
                  <span>شمارهٔ موبایل</span>
                  <input
                    ref={input}
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="۰۹۱۲ ۱۲۳ ۴۵۶۷"
                    aria-describedby="phone-mistake"
                    aria-invalid={mistake ? true : undefined}
                    value={phone}
                    onChange={(event) => {
                      setPhone(persianDigits(latinDigits(event.target.value)));
                      setMistake("");
                    }}
                  />
                </label>
                <p className="err" id="phone-mistake" role="alert">{mistake}</p>
              </>
            )}
            <div className="trap" aria-hidden="true">
              <label>وب‌سایت<input name="website" type="text" tabIndex={-1} autoComplete="off" /></label>
            </div>

            <div className="act">
              <button className="btn" type="submit" aria-busy={saving}>
                {saving ? "دارم نگهش می‌دارم" : stuck ? "دوباره امتحان کن" : oneTap ? "با شمارهٔ تلگرامم نگهش دار" : "نگهش دار"}
              </button>
              {oneTap && (
                <button className="lnk" type="button" disabled={saving} onClick={() => typeInstead()}>یه شمارهٔ دیگه می‌نویسم</button>
              )}
            </div>
            {!draft.ticket && (
              <p className="fine">
                با زدن دکمه قبول می‌کنی وقتی آرومان باز شد {app?.launchData ? "توی تلگرام یا با پیامک خبرت کنیم" : "بهت پیامک بدیم"}. <ScreenLink href="/privacy">حریم خصوصی</ScreenLink>
              </p>
            )}
          </form>
        )}
      </main>
    </>
  );
}
