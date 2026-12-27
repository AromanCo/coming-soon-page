"use client";

import { useSyncExternalStore } from "react";
import {
  answer,
  back,
  clearSession,
  loadSession,
  newSession,
  saveSession,
  skip,
  type QuizSession,
  type QuizStorage,
} from "@/lib/scent-quiz/session";
import { NOTES, QUIZ } from "./catalog";
import {
  EDIT_TOKEN,
  NAME_MAX,
  PERFUME_CODE,
  parseMix,
  type Amount,
  type Mix,
  type Perfume,
  type Place,
} from "./model";

/** The code and the token that lets this browser change the saved perfume. */
type Ticket = { code: string; token: string };

export type Draft = Perfume & {
  /** The visitor chose something, so it must not be replaced silently. */
  started: boolean;
  /** AROMAN holds exactly this version. */
  saved: boolean;
  ticket: Ticket | null;
  /** The advice they already answered with "it is fine". */
  settled: string | null;
};

type Studio = { ready: boolean; draft: Draft; quiz: QuizSession };

const STORAGE_KEY = "aroman.perfume";
const ORDINARY = { top: "mid", heart: "mid", base: "mid" } as const;

const newDraft = (ticket: Ticket | null = null): Draft => ({
  top: "lemon",
  heart: "rose",
  base: "cedar",
  amounts: { ...ORDINARY },
  name: "",
  started: false,
  saved: false,
  ticket,
  settled: null,
});

const nowhere: QuizStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

/** Inside another site's frame a browser may refuse even to name its storage. */
function browserStorage(): QuizStorage {
  try {
    return window.localStorage;
  } catch {
    return nowhere;
  }
}

const SERVER_STATE: Studio = { ready: false, draft: newDraft(), quiz: newSession() };
let state = SERVER_STATE;
const listeners = new Set<() => void>();

/** Stored data may be old or edited by hand; whatever does not make sense is dropped. */
function readDraft(): Draft {
  let stored: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(browserStorage().getItem(STORAGE_KEY) ?? "null");
    if (typeof parsed !== "object" || parsed === null) return newDraft();
    stored = parsed as Record<string, unknown>;
  } catch {
    return newDraft();
  }

  const mix = parseMix(stored, NOTES);
  if (!mix) return newDraft();
  const ticket = stored.ticket as Partial<Ticket> | null | undefined;
  const known =
    typeof ticket?.code === "string" && PERFUME_CODE.test(ticket.code) &&
    typeof ticket.token === "string" && EDIT_TOKEN.test(ticket.token)
      ? { code: ticket.code, token: ticket.token }
      : null;

  return {
    ...mix,
    name: typeof stored.name === "string" ? [...stored.name].slice(0, NAME_MAX).join("") : "",
    started: stored.started === true,
    saved: stored.saved === true && known !== null,
    ticket: known,
    settled: typeof stored.settled === "string" ? stored.settled : null,
  };
}

const readStudio = (): Studio => ({
  ready: true,
  draft: readDraft(),
  quiz: loadSession(browserStorage(), QUIZ) ?? newSession(),
});

function publish(next: Studio) {
  state = next;
  listeners.forEach((listener) => listener());
}

function writeDraft(draft: Draft) {
  try {
    browserStorage().setItem(STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Private mode or full storage: this visit still works, it just cannot resume.
  }
  publish({ ...state, draft });
}

function writeQuiz(quiz: QuizSession) {
  saveSession(browserStorage(), QUIZ, quiz);
  publish({ ...state, quiz });
}

/** Any change means AROMAN no longer holds this exact version. */
const change = (values: Partial<Draft>) =>
  writeDraft({ ...state.draft, ...values, started: true, saved: false });

export const studio = {
  rename: (name: string) => change({ name: name.trimStart() }),
  chooseNote: (place: Place, note: string) => change({ [place]: note }),
  chooseAmount: (place: Place, amount: Amount) =>
    change({ amounts: { ...state.draft.amounts, [place]: amount } }),
  /** Brings in a whole mix; the name the visitor wrote stays. */
  use: ({ top, heart, base, amounts }: Mix) => change({ top, heart, base, amounts: { ...amounts } }),
  /** One number has one perfume, so a fresh start keeps the code it already has. */
  startOver: () => writeDraft(newDraft(state.draft.ticket)),
  restore: (draft: Draft) => writeDraft(draft),
  settle: (advice: string) => writeDraft({ ...state.draft, settled: advice }),
  /** Marks a version as held, unless it was changed while it was being sent. */
  markSaved: (sent: Draft, ticket: Ticket) =>
    writeDraft({ ...state.draft, ticket, saved: samePerfume(sent, state.draft) }),
  forgetTicket: () => writeDraft({ ...state.draft, ticket: null, saved: false }),
  answer: (question: string, option: string) => writeQuiz(answer(QUIZ, state.quiz, question, option)),
  skip: () => writeQuiz(skip(QUIZ, state.quiz)),
  back: () => writeQuiz(back(state.quiz)),
  retakeQuiz: () => {
    clearSession(browserStorage());
    publish({ ...state, quiz: newSession() });
  },
};

export const sameMix = (one: Mix, other: Mix) =>
  one.top === other.top && one.heart === other.heart && one.base === other.base;

const samePerfume = (one: Perfume, other: Perfume) =>
  one.name === other.name &&
  sameMix(one, other) &&
  (["top", "heart", "base"] as const).every((place) => one.amounts[place] === other.amounts[place]);

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab may have moved the same perfume on.
  const follow = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith("aroman.")) publish(readStudio());
  };
  window.addEventListener("storage", follow);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", follow);
  };
}

function current() {
  if (!state.ready) state = readStudio();
  return state;
}

/** `ready` is false on the server and for the first paint, before the browser's own data is read. */
export const useStudio = () => useSyncExternalStore(subscribe, current, () => SERVER_STATE);
