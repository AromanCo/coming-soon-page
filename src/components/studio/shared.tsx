"use client";

import type { KeyboardEvent } from "react";
import { PLACES, type Mix } from "@/lib/perfume/model";
import { sameMix, studio, type Draft } from "@/lib/perfume/store";
import { sentence } from "@/lib/perfume/words";
import { ScreenLink } from "./navigation";
import { undo } from "./notices";

export const quizPicture = (option: string) => `/quiz/${option}.webp`;

export function HelpCard() {
  return (
    <ScreenLink className="help" href="/quiz">
      <span>
        <b>کمکم کن شروع کنم</b>
        <small>۷ تا سؤال کوتاه و تصویری</small>
      </span>
      <span className="th">
        {["rain-garden", "warm-night", "plain-tea"].map((option) => (
          <img key={option} src={quizPicture(option)} alt="" width={36} height={58} />
        ))}
      </span>
    </ScreenLink>
  );
}

/** «اولش …، بعدش …، آخرش ….» as plain reading text. */
export const MixSentence = ({ mix }: { mix: Mix }) =>
  sentence(mix).map(({ place, lead, note, end }, index) => (
    <span key={place}>
      {lead}
      <b>{note}</b>
      {end}
      {index < PLACES.length - 1 && " "}
    </span>
  ));

/** Starts from another mix, and offers their own back if it was replaced. */
export function startFrom(mix: Mix, draft: Draft, source: string) {
  const replaces = draft.started && !sameMix(draft, mix);
  studio.use(mix);
  if (replaces) {
    undo.set({
      text: `${source} اومد جای ترکیبت.`,
      action: "برگردون",
      run: () => studio.restore(draft),
      path: "/make",
    });
  }
}

/** Arrow keys move inside a group of choices; right to left, like the page. */
export function moveInGroup(event: KeyboardEvent<HTMLElement>) {
  if (!event.key.startsWith("Arrow")) return null;
  const choices = [...event.currentTarget.querySelectorAll<HTMLElement>("[role=radio]")];
  const index = choices.indexOf(document.activeElement as HTMLElement);
  if (index < 0) return null;
  event.preventDefault();
  const step = event.key === "ArrowDown" || event.key === "ArrowLeft" ? 1 : choices.length - 1;
  const next = choices[(index + step) % choices.length];
  next.focus();
  return next;
}
