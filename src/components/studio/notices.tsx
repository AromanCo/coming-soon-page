"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { NAME_MAX, nameLength } from "@/lib/perfume/model";
import { useStudio } from "@/lib/perfume/store";
import { persianDigits } from "@/lib/perfume/words";
import { sharedValue } from "@/lib/shared-value";
import { PenIcon } from "./icons";
import type { Scene } from "./scene";

type Undo = { text: string; action: string; run: () => void; path: string };
export const undo = sharedValue<Undo | null>(null);

/** `ask` invites once; `need` says the name is missing before the perfume can be kept. */
export const nameRequest = sharedValue<"ask" | "need" | null>(null);
export const nameFocused = sharedValue(false);

const NAME_INPUT = "perfume-name";
export const nameInputId = NAME_INPUT;
export const focusName = () => document.getElementById(NAME_INPUT)?.focus({ preventScroll: true });

const LEAVING_MS = 260;

/** Keeps the last words on screen while they fade away. */
function Leaving({ children, className, ...rest }: { children: ReactNode; className: string; id: string; onClick?: () => void }) {
  const [shown, setShown] = useState<{ content: ReactNode; className: string } | null>(null);
  if (children && shown?.content !== children) setShown({ content: children, className });
  const gone = !children;

  useEffect(() => {
    if (!gone) return;
    const timer = setTimeout(() => setShown(null), LEAVING_MS);
    return () => clearTimeout(timer);
  }, [gone]);

  if (!shown) return null;
  return (
    <div role="status" {...rest} className={`${gone ? shown.className : className}${gone ? " off" : ""}`}>
      {shown.content}
    </div>
  );
}

/** Comes from the top, says one thing about the name, and leaves. */
function NameToast({ scene }: { scene: Scene | null }) {
  const { draft, quiz, ready } = useStudio();
  const request = nameRequest.use();
  const focused = nameFocused.use();
  const hasUndo = undo.use() !== null;
  const editable = scene?.editable === true;
  const length = nameLength(draft.name);
  const screen = scene?.screen;

  const untouched = ready && !length && !hasUndo;
  const invite = editable && untouched && (screen === "make" || (!draft.started && quiz.index === 0));
  const invited = useRef(false);
  useEffect(() => {
    if (!invite || invited.current) return;
    const timer = setTimeout(
      () => {
        invited.current = true;
        if (!nameRequest.get()) nameRequest.set("ask");
      },
      screen === "home" ? 1300 : 900,
    );
    return () => clearTimeout(timer);
  }, [invite, screen]);

  useEffect(() => {
    if (!editable || length) nameRequest.set(null);
  }, [editable, length]);

  useEffect(() => {
    if (!request || focused) return;
    const leave = () => nameRequest.set(null);
    const timer = setTimeout(leave, request === "need" ? 7000 : 5500);
    // The label has scrolled away, so its invitation goes too.
    const onScroll = () => {
      const label = document.getElementById(NAME_INPUT);
      if (label && label.getBoundingClientRect().bottom < 0) leave();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    };
  }, [request, focused]);

  const words =
    request === "need" && !length
      ? "اول اسمش رو روی شیشه بنویس"
      : focused && length >= NAME_MAX
        ? "جای اسم پر شد"
        : !length && (focused || request)
          ? "اسمش رو روی شیشه بنویس"
          : "";
  const count = focused && length ? `${persianDigits(length)} از ${persianDigits(NAME_MAX)} حرف` : "";
  const visible = editable && !hasUndo && (words || count);

  return (
    <Leaving
      id="hint"
      className={`${words ? "says" : ""}${request === "need" ? " hot" : ""}`}
      onClick={focusName}
    >
      {visible ? <NameWords words={words} count={count} /> : null}
    </Leaving>
  );
}

const NameWords = ({ words, count }: { words: string; count: string }) => (
  <>
    <PenIcon />
    {words && <b>{words}</b>}
    {/* Read out only together with words; a count after every letter would be noise. */}
    {count && <span aria-hidden={!words}>{count}</span>}
  </>
);

/** For anything that would replace a perfume of theirs. */
function UndoToast() {
  const offer = undo.use();
  const path = usePathname();

  useEffect(() => {
    if (!offer) return;
    if (offer.path !== path) {
      // Still on the way to the screen it belongs to, or already past it.
      const timer = setTimeout(() => undo.set(null), 1500);
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(() => undo.set(null), 12_000);
    return () => clearTimeout(timer);
  }, [offer, path]);

  if (!offer || offer.path !== path) return null;
  return (
    <div id="toast" role="status">
      <p>{offer.text}</p>
      <button
        type="button"
        onClick={() => {
          undo.set(null);
          offer.run();
        }}
      >
        {offer.action}
      </button>
    </div>
  );
}

export function Notices({ scene }: { scene: Scene | null }) {
  return (
    <>
      <NameToast scene={scene} />
      <UndoToast />
    </>
  );
}
