"use client";

import type { CardFormat } from "@/lib/bottle/card-picture";
import type { Perfume } from "@/lib/perfume/model";
import { useStudio } from "@/lib/perfume/store";
import { CardPicture, useCard } from "./card-picture";
import { DownloadIcon } from "./icons";
import { TopBar } from "./shell";

type Props = { perfume: Perfume; code: string; shape: CardFormat };

/** Where a Mini App sends people for the picture itself: an ordinary browser can save it. */
export function PictureScreen(props: Props) {
  // The picture is drawn here, so the server has nothing to show for it.
  const { ready } = useStudio();
  return (
    <>
      <TopBar />
      <main className="flow cardp plain">{ready && <Picture {...props} />}</main>
    </>
  );
}

function Picture({ perfume, code, shape }: Props) {
  const card = useCard(perfume, code, shape);
  return (
    <>
      <div className="msg">
        <h1 tabIndex={-1}>عکس <q>{perfume.name}</q> آماده‌ست.</h1>
        <p>دانلودش کن و توی اینستاگرام یا هر جای دیگه بذارش.</p>
      </div>
      <CardPicture card={card} name={perfume.name} />
      <div className="get">
        <p className="err" role="status">{card.message}</p>
        <div>
          <button className="btn" type="button" onClick={card.download} disabled={!card.source}>
            <DownloadIcon />دانلود {card.formatName}
          </button>
        </div>
      </div>
    </>
  );
}
