"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { liquidOf, noteColour } from "@/lib/bottle/colour";
import { buzz } from "@/lib/mini-app/telegram";
import { isStill, isWide } from "@/lib/motion";
import { NOTES, noteOf } from "@/lib/perfume/catalog";
import { report, updatePerfume } from "@/lib/perfume/client-api";
import { PLACES, cleanName, type Amount, type Place } from "@/lib/perfume/model";
import { studio, useStudio } from "@/lib/perfume/store";
import { FAMILIES, PLACE_WORD, adviceFor, searchNotes, sentence, type Advice } from "@/lib/perfume/words";
import type { QuizNote } from "@/lib/scent-quiz/result";
import { Dropper } from "./dropper";
import { SearchIcon } from "./icons";
import { colourOf } from "./note-list";
import { useGo } from "./navigation";
import { focusName, nameRequest, undo } from "./notices";
import { lastSave } from "./save-screen";
import { stageLight, useScene } from "./scene";
import { moveInGroup } from "./shared";
import { TopBar, TopLink } from "./shell";

export function MakeScreen() {
  const { ready, draft } = useStudio();
  const go = useGo();
  const [place, setPlace] = useState<Place>("top");
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const keepButton = useRef<HTMLButtonElement>(null);
  const noteId = draft[place];

  useScene({ screen: "make", liquid: liquidOf(draft), name: "", editable: true });
  useEffect(() => report("make_start"), []);

  const chooseNote = (note: QuizNote) => {
    buzz("touch");
    stageLight.prepare({ duration: 800, swell: 0.22 });
    studio.chooseNote(note.place as Place, note.id);
    setPlace(note.place as Place);
    setQuery("");
  };

  const settleAmount = (amount: Amount) => {
    buzz("touch");
    if (amount === draft.amounts[place]) {
      stageLight.prepare({ duration: 450 });
      stageLight.change(liquidOf(draft));
      return;
    }
    stageLight.prepare({ duration: 900, swell: 0.12 });
    studio.chooseAmount(place, amount);
  };

  const keep = async () => {
    undo.set(null);
    if (!cleanName(draft.name)) {
      nameRequest.set("need");
      if (!isWide()) window.scrollTo({ top: 0, behavior: isStill() ? "instant" : "smooth" });
      focusName();
      return;
    }
    if (draft.saved) return go.to("/card");
    if (!draft.ticket) return go.to("/save");

    setSaving(true);
    const outcome = await updatePerfume(draft);
    setSaving(false);
    if (outcome.kind === "saved") {
      studio.markSaved(draft, outcome);
      lastSave.set({ problem: null, changed: true });
      return go.to("/card");
    }
    if (outcome.kind === "unknown") studio.forgetTicket();
    lastSave.set({ problem: outcome.kind === "unknown" ? null : outcome.kind, changed: true });
    go.to("/save");
  };

  return (
    <>
      <TopBar><TopLink href="/quiz">کمکم کن</TopLink></TopBar>
      <main className="flow make">
        {ready && (
          <div>
            <h1 tabIndex={-1} className="sent">
              {sentence(draft).map((part) => (
                <Fragment key={part.place}>
                <span className="cl">
                  {part.lead}
                  <button
                    type="button"
                    style={colourOf(draft[part.place])}
                    aria-expanded={place === part.place}
                    onClick={() => { setPlace(part.place); setQuery(""); }}
                  >
                    {part.note}
                  </button>
                  {part.end}
                </span>{" "}
                </Fragment>
              ))}
            </h1>

            <div className="pick">
              <p className="ask" id="amount-question"><b>{noteOf(noteId).name}</b> چقدر باشه؟</p>
              <Dropper
                amount={draft.amounts[place]}
                colour={noteColour(noteId)}
                labelledBy="amount-question"
                onFollow={(level) => stageLight.follow(liquidOf(draft, { live: { place, level } }))}
                onSettle={settleAmount}
              />
            </div>

            <label className="find">
              <SearchIcon />
              <input
                type="search"
                autoComplete="off"
                enterKeyHint="search"
                aria-label="جستجوی نت"
                placeholder="دنبال یه بو می‌گردی؟ مثلاً وانیل"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Escape" || !query) return;
                  event.preventDefault();
                  setQuery("");
                }}
              />
            </label>
            <NoteChoices place={place} query={query} chosen={PLACES.map((each) => draft[each])} onChoose={chooseNote} />

            <div className="act">
              <AdviceCard
                advice={adviceFor(draft)}
                settled={draft.settled}
                onLess={() => {
                  stageLight.prepare({ duration: 700, swell: 0.12 });
                  studio.chooseAmount("base", "mid");
                  keepButton.current?.focus({ preventScroll: true });
                }}
                onFine={(key) => {
                  studio.settle(key);
                  keepButton.current?.focus({ preventScroll: true });
                }}
              />
              <button ref={keepButton} className="btn" type="button" aria-busy={saving} disabled={saving} onClick={() => void keep()}>
                {saving ? "دارم نگهش می‌دارم" : "نگهش دار"}
              </button>
            </div>
          </div>
        )}
      </main>
    </>
  );
}

type ChoicesProps = { place: Place; query: string; chosen: string[]; onChoose: (note: QuizNote) => void };

function NoteChoices({ place, query, chosen, onChoose }: ChoicesProps) {
  const option = (note: QuizNote, withPlace = false) => (
    <button
      key={note.id}
      type="button"
      role="radio"
      aria-checked={chosen.includes(note.id)}
      style={colourOf(note.id)}
      onClick={() => onChoose(note)}
    >
      <i />
      {note.name}
      {withPlace && <small>{PLACE_WORD[note.place as Place]}</small>}
    </button>
  );

  if (query.trim()) {
    const found = searchNotes(query);
    return (
      <div className="fams">
        {found.length ? (
          <div className="notes" role="radiogroup" aria-label="نتیجهٔ جستجو" onKeyDown={moveInGroup}>{found.map((note) => option(note, true))}</div>
        ) : (
          <p className="none">«{query.trim()}» رو هنوز نداریم. یه اسم دیگه امتحان کن.</p>
        )}
      </div>
    );
  }

  return (
    <div className="fams" role="radiogroup" aria-label={`نت‌های ${PLACE_WORD[place]}`} onKeyDown={moveInGroup}>
      {FAMILIES.map((family) => {
        const here = NOTES.filter((note) => note.place === place && family.notes.includes(note.id));
        return here.length ? (
          <div className="fam" key={family.name}>
            <span aria-hidden="true">{family.name}</span>
            <div className="notes" role="group" aria-label={family.name}>
              {here.map((note) => option(note))}
            </div>
          </div>
        ) : null;
      })}
    </div>
  );
}

type AdviceProps = { advice: Advice | null; settled: string | null; onLess: () => void; onFine: (key: string) => void };

function AdviceCard({ advice, settled, onLess, onFine }: AdviceProps) {
  const card = useRef<HTMLDivElement>(null);
  const shown = advice && advice.key !== settled ? advice : null;
  const key = shown?.key;

  // On a phone the advice must not sit on the control it talks about.
  useLayoutEffect(() => {
    const control = document.querySelector(".pip");
    if (!key || isWide() || !card.current || !control) return;
    const covered = control.getBoundingClientRect().bottom + 12 - card.current.getBoundingClientRect().top;
    if (covered > 0) window.scrollBy({ top: covered, behavior: isStill() ? "instant" : "smooth" });
  }, [key]);

  return (
    <div className="slot" role="status">
      {shown && (
        <div className="tip" ref={card} key={shown.key}>
          <p>{shown.text}</p>
          <div>
            <button type="button" onClick={onLess}>{shown.action}</button>
            <button type="button" onClick={() => onFine(shown.key)}>همین خوبه</button>
          </div>
        </div>
      )}
    </div>
  );
}
