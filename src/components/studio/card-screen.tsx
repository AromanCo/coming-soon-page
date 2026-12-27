"use client";

import { useEffect } from "react";
import { cardInTelegram, telegramApp } from "@/lib/mini-app/telegram";
import { report } from "@/lib/perfume/client-api";
import type { Perfume } from "@/lib/perfume/model";
import { useStudio } from "@/lib/perfume/store";
import { CardPicture, useCard } from "./card-picture";
import { DownloadIcon, SendIcon } from "./icons";
import { useGo } from "./navigation";
import { lastSave } from "./save-screen";
import { TopBar, TopLink } from "./shell";

export function CardScreen() {
  const { ready, draft } = useStudio();
  const go = useGo();
  const code = draft.saved ? draft.ticket?.code : undefined;

  useEffect(() => {
    if (ready && !code) go.instead("/make");
  }, [ready, code, go]);

  return (
    <>
      <TopBar><TopLink href="/make">عوضش کنم</TopLink></TopBar>
      <main className="flow cardp">{ready && code && <Card perfume={draft} code={code} />}</main>
    </>
  );
}

function Card({ perfume, code }: { perfume: Perfume; code: string }) {
  const { changed } = lastSave.use();
  const app = telegramApp.use();
  const card = useCard(perfume, code);
  const { address, qr, setMessage } = card;

  const download = () => {
    if (!app) return card.download();
    // Telegram does not save files that a page makes, so the browser does it.
    app.openLink(`${address}/picture?shape=${card.format}`);
    setMessage("عکس توی مرورگرت باز می‌شه و از همون‌جا دانلودش می‌کنی.");
  };

  const share = async () => {
    try {
      if (app) {
        app.share(cardInTelegram(code) ?? address, `«${perfume.name}». خودم ساختمش.`);
      } else if (navigator.share) {
        await navigator.share({ title: perfume.name, text: "خودم ساختمش.", url: address });
      } else {
        await navigator.clipboard.writeText(address);
        setMessage("لینکش کپی شد. هر جا خواستی بفرستش.");
      }
      report("card_share", false);
    } catch (error) {
      // Closing the share sheet is not a problem worth a message.
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setMessage(`لینکش اینه: ${address}`);
      }
    }
  };

  return (
    <>
      <div className="msg">
        <h1 tabIndex={-1}>{changed ? "تغییرش رو هم نگه داشتیم." : "نگهش داشتیم."}</h1>
        <p>وقتی آرومان باز شد، با همین شماره عطرت منتظرته.</p>
        <h2>این کارت رو برای دوستات بفرست.</h2>
      </div>

      <CardPicture card={card} name={perfume.name} />

      <div className="give">
        <p>با کد گوشهٔ کارت، عطرت رو باز می‌کنن. شماره‌ت روش نیست.</p>
        <div className="id">
          <svg viewBox={`-1 -1 ${qr.size + 2} ${qr.size + 2}`} role="img" aria-label="QR کارت عطر">
            <path d={qr.path} fill="#24161C" />
          </svg>
          <div>
            <span>کد عطرت</span>
            <b className="code">{code}</b>
          </div>
        </div>
      </div>

      <div className="get">
        <p className="err" role="status">{card.message}</p>
        <div>
          <button className="btn" type="button" onClick={download} disabled={!card.source}><DownloadIcon />دانلود {card.formatName}</button>
          <button className="btn alt" type="button" onClick={() => void share()}><SendIcon />بفرستش</button>
        </div>
      </div>
    </>
  );
}
