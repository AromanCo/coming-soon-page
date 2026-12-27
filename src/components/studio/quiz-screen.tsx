"use client";

import { useEffect, useRef, useState } from "react";
import { EMPTY, liquidOf } from "@/lib/bottle/colour";
import { buzz } from "@/lib/mini-app/telegram";
import { isStill } from "@/lib/motion";
import { QUIZ } from "@/lib/perfume/catalog";
import { report } from "@/lib/perfume/client-api";
import { studio, useStudio } from "@/lib/perfume/store";
import { DISLIKE_WORDS, persianDigits } from "@/lib/perfume/words";
import { notesFor, readResult, isComplete, type QuizAnswers, type QuizResult } from "@/lib/scent-quiz/result";
import { isFinished } from "@/lib/scent-quiz/session";
import { useGo } from "./navigation";
import { stageLight, useScene } from "./scene";
import { NoteList } from "./note-list";
import { moveInGroup, quizPicture, startFrom } from "./shared";
import { TopBar, TopLink } from "./shell";

const COUNT = QUIZ.questions.length;
const ORDINARY = { top: "mid", heart: "mid", base: "mid" } as const;

const mixOf = (notes: QuizResult["notes"]) => ({
  top: notes.top.id,
  heart: notes.heart.id,
  base: notes.base.id,
  amounts: ORDINARY,
});

/** The bottle fills a little more with every answer. */
function liquidSoFar(answers: QuizAnswers) {
  const given = Object.keys(answers).length;
  return given ? liquidOf(mixOf(notesFor(QUIZ, answers)), { strength: 0.3 + (0.7 * given) / COUNT }) : EMPTY;
}

export function QuizScreen() {
  const { ready, draft, quiz } = useStudio();
  const go = useGo();
  /** The question just answered stays a moment, so its answer and the light can be seen. */
  const [resting, setResting] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);

  const index = resting ?? Math.min(quiz.index, COUNT - 1);
  const question = QUIZ.questions[index];
  const chosen = quiz.answers[question.id];
  const finished = ready && resting === null && isFinished(QUIZ, quiz);
  const disliking = question.id === "dislike";

  useScene({ screen: "quiz", liquid: liquidSoFar(quiz.answers), name: draft.name });
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (finished) go.instead("/quiz/result");
  }, [finished, go]);

  const show = () => {
    setResting(null);
    window.scrollTo({ top: 0, behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
  };

  const choose = (option: string) => {
    if (resting !== null) return;
    buzz("touch");
    if (index === 0) report("quiz_start");
    if (index === COUNT - 1) report("quiz_finish");
    stageLight.prepare({ duration: disliking ? 1000 : 750, swell: disliking ? 0 : 0.38 });
    studio.answer(question.id, option);
    setResting(index);
    const pause = disliking ? (isStill() ? 900 : 1500) : isStill() ? 0 : 520;
    timer.current = setTimeout(show, pause);
  };

  return (
    <>
      <div
        className="prog"
        role="progressbar"
        aria-label="پیشرفت آزمون"
        aria-valuemin={0}
        aria-valuemax={COUNT}
        aria-valuenow={ready ? Math.min(quiz.index, COUNT) : 0}
      >
        {QUIZ.questions.map(({ id }, step) => (
          <i key={id} className={step < index || step === resting ? "on" : ""} />
        ))}
      </div>
      <TopBar>
        {index > 0 ? (
          <button type="button" onClick={() => { studio.back(); show(); }} disabled={resting !== null}>قبلی</button>
        ) : (
          <TopLink href="/">خونه</TopLink>
        )}
      </TopBar>
      <main className="flow quiz">
        {ready && (
          <div key={question.id} className={question.options.length > 4 ? "wide" : ""}>
            <p className="count">سؤال {persianDigits(index + 1)} از {persianDigits(COUNT)}</p>
            <h1 id="question" ref={heading} tabIndex={-1}>{question.text}</h1>
            <div
              role="radiogroup"
              aria-labelledby="question"
              className={`pics${disliking ? " no" : ""}${resting !== null ? " done" : ""}`}
              onKeyDown={moveInGroup}
            >
              {question.options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={chosen === option.id}
                  className={`pic${option.id === "none" ? " fine-all" : ""}`}
                  onClick={() => choose(option.id)}
                >
                  <span className="im"><img src={quizPicture(option.id)} alt="" width={720} height={540} /></span>
                  {option.label}
                </button>
              ))}
            </div>
            {disliking && (
              <div className="say" role="status">{chosen && <p>{DISLIKE_WORDS[chosen].now}</p>}</div>
            )}
            {question.optional && !chosen && (
              <button className="lnk skip" type="button" onClick={() => { report("quiz_finish"); studio.skip(); }}>ردش کن</button>
            )}
          </div>
        )}
      </main>
    </>
  );
}

export function ResultScreen() {
  const { ready, draft, quiz } = useStudio();
  const go = useGo();
  const complete = isComplete(QUIZ, quiz.answers);

  useScene({ screen: "result", liquid: liquidSoFar(quiz.answers), name: draft.name });
  useEffect(() => {
    if (ready && !complete) go.instead("/quiz");
  }, [ready, complete, go]);

  if (!ready || !complete) return <><TopBar /><main className="flow res" /></>;

  const { mood, notes } = readResult(QUIZ, quiz.answers);
  const mix = mixOf(notes);
  const kept = DISLIKE_WORDS[quiz.answers.dislike]?.later;

  return (
    <>
      <TopBar>
        <button type="button" onClick={() => { studio.retakeQuiz(); go.instead("/quiz"); }}>دوباره آزمون بدم</button>
      </TopBar>
      <main className="flow res">
        <div>
          <p className="sub">{mood.subtitle}</p>
          <h1 tabIndex={-1}>{mood.title}</h1>
          <p className="txt">{mood.text}</p>
          <NoteList notes={notes} />
          <button
            className="btn big"
            type="button"
            onClick={() => { startFrom(mix, draft, "نت‌های آزمون"); go.to("/make"); }}
          >
            با همینا عطرم رو بسازم
          </button>
          {kept && <p className="fine">{kept}</p>}
        </div>
      </main>
    </>
  );
}
