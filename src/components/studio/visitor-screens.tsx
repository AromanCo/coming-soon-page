"use client";

import { useEffect } from "react";
import { EMPTY, liquidOf } from "@/lib/bottle/colour";
import { QUIZ } from "@/lib/perfume/catalog";
import { report } from "@/lib/perfume/client-api";
import type { Perfume } from "@/lib/perfume/model";
import { notesOfMood, type QuizMood } from "@/lib/scent-quiz/result";
import { ScreenLink } from "./navigation";
import { NoteList } from "./note-list";
import { useScene } from "./scene";
import { HelpCard, MixSentence } from "./shared";
import { TopBar } from "./shell";

const Begin = () => (
  <div className="go">
    <ScreenLink className="btn" href="/make">مال خودم رو بسازم</ScreenLink>
    <HelpCard />
  </div>
);

/** What a friend sees after opening a card. */
export function FriendScreen({ perfume }: { perfume: Perfume }) {
  useScene({ screen: "friend", liquid: liquidOf(perfume), name: perfume.name });
  useEffect(() => report("friend_view"), []);

  return (
    <>
      <TopBar />
      <main className="flow res">
        <div>
          <p className="sub">یکی از دوستات اینو ساخته</p>
          <h1 tabIndex={-1}><q>{perfume.name}</q></h1>
          <p className="trio"><MixSentence mix={perfume} /></p>
          <Begin />
        </div>
      </main>
    </>
  );
}

/** A result of the quiz that someone shared, now or from the first version of the site. */
export function MoodScreen({ mood }: { mood: QuizMood }) {
  const notes = notesOfMood(QUIZ, mood.key);
  const mix = { top: notes.top.id, heart: notes.heart.id, base: notes.base.id, amounts: { top: "mid", heart: "mid", base: "mid" } } as const;
  useScene({ screen: "result", liquid: liquidOf(mix), name: "" });

  return (
    <>
      <TopBar />
      <main className="flow res">
        <div>
          <p className="sub">نتیجهٔ آزمون یکی از دوستات</p>
          <h1 tabIndex={-1}>{mood.title}</h1>
          <p className="txt">{mood.text}</p>
          <NoteList notes={notes} />
          <ScreenLink className="btn big" href="/quiz">آزمون خودم رو بدم</ScreenLink>
        </div>
      </main>
    </>
  );
}

/** An empty bottle, because there is nothing behind this address. */
export function EmptyScreen({ title, text }: { title: string; text: string }) {
  useScene({ screen: "lost", liquid: EMPTY, name: "" });

  return (
    <>
      <TopBar />
      <main className="flow res">
        <div>
          <h1 className="mid" tabIndex={-1}>{title}</h1>
          <p className="trio">{text}</p>
          <Begin />
        </div>
      </main>
    </>
  );
}
