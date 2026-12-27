import type { CSSProperties } from "react";
import { noteColour } from "@/lib/bottle/colour";
import { PLACES } from "@/lib/perfume/model";
import { PLACE_WORD } from "@/lib/perfume/words";
import type { QuizResult } from "@/lib/scent-quiz/result";

export const colourOf = (note: string) => ({ "--c": noteColour(note) }) as CSSProperties;

export const NoteList = ({ notes }: { notes: QuizResult["notes"] }) => (
  <dl className="three">
    {PLACES.map((place) => (
      <div key={place}>
        <dt><i style={colourOf(notes[place].id)} />{PLACE_WORD[place]}</dt>
        <dd>{notes[place].name}</dd>
      </div>
    ))}
  </dl>
);
