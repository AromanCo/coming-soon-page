"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { liquidOf } from "@/lib/bottle/colour";
import { bottle } from "@/lib/bottle/renderer";
import { isStill } from "@/lib/motion";
import type { Perfume } from "@/lib/perfume/model";
import { QUIZ } from "@/lib/perfume/catalog";
import { studio, useStudio } from "@/lib/perfume/store";
import { SAMPLES, noteNames, persianDigits } from "@/lib/perfume/words";
import { isFinished } from "@/lib/scent-quiz/session";
import { LogoFull } from "./logo";
import { ScreenLink, useGo } from "./navigation";
import { nameRequest, undo } from "./notices";
import { stageLight, takeOff, useScene } from "./scene";
import { HelpCard, MixSentence, startFrom } from "./shared";
import { TopBar } from "./shell";
import { Label } from "./stage";

type Hero = { kind: string; title: ReactNode; text: ReactNode; actions: ReactNode; next: { href: string; label: string } };

/** The first screen speaks to whoever came back. */
function useHero(): Hero {
  const { ready, draft, quiz } = useStudio();
  const go = useGo();
  const title = draft.name ? <q>{draft.name}</q> : "عطرت";

  if (ready && draft.saved) {
    return {
      kind: "saved",
      title: <>{title} پیش ماست.</>,
      text: "وقتی آرومان باز شد، با همین شماره عطرت منتظرته.",
      actions: (
        <>
          <ScreenLink className="btn" href="/card">کارتش رو ببینم</ScreenLink>
          <ScreenLink className="btn alt" href="/make">عوضش کنم</ScreenLink>
        </>
      ),
      next: { href: "/card", label: "کارتش رو ببینم" },
    };
  }

  if (ready && draft.started) {
    const startOver = () => {
      studio.startOver();
      undo.set({
        text: "عطر قبلیت رو کنار گذاشتیم.",
        action: "برش گردون",
        run: () => studio.restore(draft),
        path: "/make",
      });
      go.to("/make");
    };
    return {
      kind: "started",
      title: <>{title} هنوز تموم نشده.</>,
      text: <><MixSentence mix={draft} /> همه‌ش سر جاشه.</>,
      actions: (
        <>
          <ScreenLink className="btn" href="/make">ادامه‌ش بدم</ScreenLink>
          <button className="btn alt" type="button" onClick={startOver}>یکی دیگه از اول بسازم</button>
        </>
      ),
      next: { href: "/make", label: "ادامه‌ش بدم" },
    };
  }

  if (ready && quiz.index > 0 && !isFinished(QUIZ, quiz)) {
    return {
      kind: "quiz",
      title: "آزمونت نصفه مونده.",
      text: `تا سؤال ${persianDigits(quiz.index + 1)} اومدی. جواب‌هات سر جاشونه.`,
      actions: (
        <>
          <ScreenLink className="btn" href="/quiz">ادامه‌ش بدم</ScreenLink>
          <ScreenLink className="btn alt" href="/make">بدون آزمون بسازم</ScreenLink>
        </>
      ),
      next: { href: "/quiz", label: "ادامهٔ آزمون" },
    };
  }

  return {
    kind: "first",
    title: <>خودم <br className="wide-only" />ساختمش.</>,
    text: "تو ترکیبش کن، ما برات درستش می‌کنیم.",
    actions: (
      <>
        <ScreenLink className="btn" href="/make">عطرم رو بسازم</ScreenLink>
        <HelpCard />
      </>
    ),
    next: { href: "/make", label: "عطرم رو بسازم" },
  };
}

export function HomeScreen({ social }: { social: ReactNode }) {
  const { draft } = useStudio();
  const hero = useHero();
  useScene({ screen: "home", liquid: liquidOf(draft), name: "", editable: true, layout: hero.kind });

  return (
    <>
      <TopBar>
        <span className="note">به‌زودی باز می‌شه</span>
      </TopBar>
      <main>
        <section className={`hero${hero.kind === "first" ? "" : " back"}`}>
          <div>
            <h1 tabIndex={-1}>{hero.title}</h1>
            <p>{hero.text}</p>
            <div className="go">{hero.actions}</div>
          </div>
        </section>

        <section className="sec smps">
          <div className="in">
            <h2>هر ترکیبی، نور خودش رو داره.</h2>
            <p>خواستی از یکیشون شروع کنی، بزن روی شیشه‌ش.</p>
          </div>
          <div className="row" role="group" aria-label="چهار عطر نمونه">
            {SAMPLES.map((sample) => <SampleBottle key={sample.name} sample={sample} />)}
          </div>
        </section>

        <section className="sec two">
          <h2>چطوری درست می‌شه؟</h2>
          <ol className="steps">
            <Step number="۱" title="نت‌ها رو انتخاب می‌کنی">یکی برای اولش، یکی برای وسطش، یکی برای آخرش.</Step>
            <Step number="۲" title="اسمش رو خودت می‌ذاری">همون اسم می‌ره روی برچسب شیشه.</Step>
            <Step number="۳" title="ما درستش می‌کنیم">آرومان که باز شد، فرمولش رو درمیاریم و توی شیشه می‌ریزیمش.</Step>
          </ol>
        </section>

        <section className="sec two">
          <h2>شاید بپرسی</h2>
          <div>
            <Question title="اگه ترکیبم خوب درنیاد چی؟">
              هر چیزی رو می‌تونی کنار هم بذاری. اگه یکی بوی اون یکی رو بپوشونه همون‌جا بهت می‌گیم، ولی تصمیمش با خودته.
            </Question>
            <Question title="الان که بسازم، چی می‌شه؟">
              عطرت با یه کد مخصوص خودش می‌مونه. آرومان که باز شد با پیامک خبرت می‌کنیم و از همون‌جا ادامه می‌دی.
            </Question>
            <Question title="شماره‌م رو برای چی می‌خواید؟">
              برای اینکه عطرت رو به اسم خودت نگه داریم و روز شروع خبرت کنیم. روی کارت عطرت دیده نمی‌شه.
            </Question>
          </div>
        </section>

        <section className="end">
          <h2>اسمش رو چی می‌ذاری؟</h2>
          <ScreenLink className="btn" href={hero.next.href}>{hero.next.label}</ScreenLink>
        </section>
      </main>

      <footer>
        <LogoFull />
        <div>
          {social}
          <ScreenLink href="/privacy">حریم خصوصی</ScreenLink>
        </div>
      </footer>
      <Dock key={hero.kind} {...hero.next} />
    </>
  );
}

const Step = ({ number, title, children }: { number: string; title: string; children: ReactNode }) => (
  <li>
    <span className="n">{number}</span>
    <div>
      <b>{title}</b>
      <span>{children}</span>
    </div>
  </li>
);

const Question = ({ title, children }: { title: string; children: ReactNode }) => (
  <details>
    <summary>{title}<i /></summary>
    <p>{children}</p>
  </details>
);

/** The whole bottle is the button. It grows into the big one on the next screen. */
function SampleBottle({ sample }: { sample: Perfume }) {
  const { draft } = useStudio();
  const go = useGo();
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    // Drawn just before it scrolls into view, each bottle in a turn of its own.
    let near = false;
    let turn = 0;
    const draw = () => {
      window.clearTimeout(turn);
      if (!near) return;
      turn = window.setTimeout(() => void bottle.draw(element, liquidOf(sample)));
    };
    const watch = new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting;
        draw();
      },
      { rootMargin: "300px" },
    );
    watch.observe(element);
    const leave = bottle.subscribe(draw);
    window.addEventListener("resize", draw);
    return () => {
      window.clearTimeout(turn);
      watch.disconnect();
      leave();
      window.removeEventListener("resize", draw);
    };
  }, [sample]);

  const begin = () => {
    const box = canvas.current?.getBoundingClientRect();
    if (box) takeOff.set({ x: box.left, y: box.top, width: box.width });
    stageLight.start(liquidOf(sample));
    startFrom(sample, draft, `نت‌های «${sample.name}»`);
    go.to("/make");
  };

  return (
    <button
      type="button"
      className="smp"
      aria-label={`با ${sample.name} شروع کن: ${noteNames(sample)}`}
      onClick={begin}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse" && canvas.current) shine(canvas.current, sample);
      }}
    >
      <span className="mini">
        <span className="stage">
          <canvas ref={canvas} aria-hidden="true" />
          <SampleLabel name={sample.name} />
        </span>
      </span>
      <span className="cap">{noteNames(sample)}</span>
    </button>
  );
}

/** Letter sizes need the browser's own ruler, so the label waits for it. */
function SampleLabel({ name }: { name: string }) {
  const { ready } = useStudio();
  const [fonts, setFonts] = useState(false);
  useEffect(() => {
    let here = true;
    document.fonts.load('400 40px "Noto Nastaliq Urdu"', "خ").finally(() => here && setFonts(true));
    return () => void (here = false);
  }, []);
  return ready && fonts ? <Label name={name} /> : null;
}

const shining = new WeakSet<HTMLCanvasElement>();

function shine(canvas: HTMLCanvasElement, sample: Perfume) {
  if (isStill() || !bottle.fast || shining.has(canvas)) return;
  shining.add(canvas);
  const liquid = liquidOf(sample);
  const begun = performance.now();
  const step = (time: number) => {
    const progress = Math.min(1, Math.max(0, (time - begun) / 800));
    void bottle.draw(canvas, liquid, { glow: 1 + 0.32 * Math.sin(Math.PI * progress) });
    if (progress < 1 && canvas.isConnected) requestAnimationFrame(step);
    else shining.delete(canvas);
  };
  requestAnimationFrame(step);
}

/** On a phone the main button stays within reach once its own copy has scrolled away. */
function Dock({ href, label }: { href: string; label: string }) {
  const [resting, setResting] = useState(true);
  useEffect(() => {
    const seen = new Set<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) seen.add(entry.target);
          else seen.delete(entry.target);
        }
        setResting(seen.size > 0);
      },
      { rootMargin: "0px 0px -12px 0px" },
    );
    document.querySelectorAll(".hero .btn, .end .btn").forEach((button) => observer.observe(button));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="dock" inert={resting}>
      <ScreenLink className="btn" href={href} onClick={() => nameRequest.set(null)}>{label}</ScreenLink>
    </div>
  );
}
