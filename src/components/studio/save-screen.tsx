"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { liquidOf } from "@/lib/bottle/colour";
import { savePerfume, updatePerfume, type SaveOutcome } from "@/lib/perfume/client-api";
import { cleanName } from "@/lib/perfume/model";
import { studio, useStudio } from "@/lib/perfume/store";
import { latinDigits, persianDigits, phoneDigits, phoneProblem } from "@/lib/perfume/words";
import { sharedValue } from "@/lib/shared-value";
import { useScene } from "./scene";
import { TopBar, TopLink } from "./shell";

type Problem = Extract<SaveOutcome["kind"], "offline" | "failed" | "too-many" | "bad-phone">;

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
  const router = useRouter();
  const { problem } = lastSave.use();
  const [phone, setPhone] = useState("");
  const [mistake, setMistake] = useState("");
  const [saving, setSaving] = useState(false);
  const [reconnected, setReconnected] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const name = cleanName(draft.name);
  const stuck = problem !== null && problem !== "bad-phone";
  const waiting = stuck && !(problem === "offline" && reconnected);

  useScene({ screen: "save", liquid: liquidOf(draft), name: draft.name, dimmed: waiting, layout: String(stuck) });

  useEffect(() => {
    if (ready && !name) router.replace("/make");
  }, [ready, name, router]);

  useEffect(() => {
    const onOnline = () => setReconnected(true);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("online", onOnline);
      lastSave.set({ ...lastSave.get(), problem: null });
    };
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    const wrong = draft.ticket ? "" : phoneProblem(phone, name);
    if (wrong) {
      setMistake(wrong);
      input.current?.focus({ preventScroll: true });
      return;
    }

    const website = String(new FormData(event.currentTarget).get("website") ?? "");
    setSaving(true);
    const outcome = draft.ticket
      ? await updatePerfume(draft)
      : await savePerfume(draft, phoneDigits(phone), website);
    setSaving(false);

    if (outcome.kind === "saved") {
      studio.markSaved(draft, outcome);
      lastSave.set({ problem: null, changed: draft.ticket !== null });
      router.replace("/card");
    } else if (outcome.kind === "unknown") {
      studio.forgetTicket();
      lastSave.set({ problem: null, changed: false });
    } else if (outcome.kind === "bad-phone") {
      setMistake("این شماره درست نیست. یه نگاه دیگه بهش بنداز.");
      input.current?.focus({ preventScroll: true });
    } else {
      setReconnected(false);
      lastSave.set({ problem: outcome.kind, changed: false });
      requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
    }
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

            {!draft.ticket && (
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
                {saving ? "دارم نگهش می‌دارم" : stuck ? "دوباره امتحان کن" : "نگهش دار"}
              </button>
            </div>
            {!draft.ticket && (
              <p className="fine">
                با زدن دکمه قبول می‌کنی وقتی آرومان باز شد بهت پیامک بدیم. <Link href="/privacy">حریم خصوصی</Link>
              </p>
            )}
          </form>
        )}
      </main>
    </>
  );
}
