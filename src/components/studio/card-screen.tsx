"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { drawCard, type CardFormat } from "@/lib/bottle/card-picture";
import { bottle } from "@/lib/bottle/renderer";
import { report } from "@/lib/perfume/client-api";
import type { Perfume } from "@/lib/perfume/model";
import { useStudio } from "@/lib/perfume/store";
import { qrPicture, type QrPicture } from "@/lib/qr";
import { DownloadIcon, SendIcon } from "./icons";
import { lastSave } from "./save-screen";
import { moveInGroup } from "./shared";
import { TopBar, TopLink } from "./shell";

const FORMATS: { id: CardFormat; name: string; shape: string }[] = [
  { id: "story", name: "استوری", shape: "r916" },
  { id: "post", name: "پست", shape: "r11" },
];

export function CardScreen() {
  const { ready, draft } = useStudio();
  const router = useRouter();
  const code = draft.saved ? draft.ticket?.code : undefined;

  useEffect(() => {
    if (ready && !code) router.replace("/make");
  }, [ready, code, router]);

  return (
    <>
      <TopBar><TopLink href="/make">عوضش کنم</TopLink></TopBar>
      <main className="flow cardp">{ready && code && <Card perfume={draft} code={code} />}</main>
    </>
  );
}

function Card({ perfume, code }: { perfume: Perfume; code: string }) {
  const { changed } = lastSave.use();
  const [format, setFormat] = useState<CardFormat>("story");
  const [message, setMessage] = useState("");
  const address = `${process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin}/c/${code}`;
  const qr = useMemo(() => qrPicture(address), [address]);
  const picture = useCardPicture(perfume, qr, format);
  const formatName = FORMATS.find(({ id }) => id === format)?.name;

  const download = () => {
    picture.canvas.current?.toBlob(
      (file) => {
        if (!file) return setMessage("عکس آماده نشد. انگشتت رو روی عکس نگه دار و ذخیره‌ش کن.");
        const link = document.createElement("a");
        link.href = URL.createObjectURL(file);
        link.download = `aroman-${code}-${format}.jpg`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
        report("card_download", false);
        setMessage("اگه عکس ذخیره نشد، انگشتت رو روی خود عکس نگه دار.");
      },
      "image/jpeg",
      0.94,
    );
  };

  const share = async () => {
    try {
      if (navigator.share) {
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

      <div className="pc">
        <div className="seg" role="radiogroup" aria-label="اندازهٔ عکس" onKeyDown={(event) => moveInGroup(event)?.click()}>
          {FORMATS.map(({ id, name, shape }) => (
            <button key={id} type="button" role="radio" aria-checked={format === id} onClick={() => { setFormat(id); setMessage(""); }}>
              <i className={shape} />
              {name}
            </button>
          ))}
        </div>
        {/* A real picture, so a long press saves it even where downloads do not work. */}
        <div className={`story ${format}`}>
          {picture.source && <img src={picture.source} alt={`کارت عطر ${perfume.name}`} />}
        </div>
      </div>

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
        <p className="err" role="status">{message}</p>
        <div>
          <button className="btn" type="button" onClick={download} disabled={!picture.source}><DownloadIcon />دانلود {formatName}</button>
          <button className="btn alt" type="button" onClick={() => void share()}><SendIcon />بفرستش</button>
        </div>
      </div>
    </>
  );
}

function useCardPicture(perfume: Perfume, qr: QrPicture, format: CardFormat) {
  const [source, setSource] = useState("");
  const canvas = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let here = true;
    let latest = 0;
    const draw = async () => {
      const turn = ++latest;
      const drawn = await drawCard(perfume, qr, format);
      if (!here || turn !== latest) return;
      canvas.current = drawn;
      setSource(drawn?.toDataURL("image/jpeg", 0.94) ?? "");
    };
    let leave = () => {};
    void Promise.all([
      document.fonts.load('400 40px "Noto Nastaliq Urdu"', "خ"),
      document.fonts.load('250 40px "Vazirmatn Variable"', "خ"),
    ]).finally(() => {
      if (!here) return;
      leave = bottle.subscribe(() => void draw());
      void bottle.sharpen();
    });
    return () => {
      here = false;
      leave();
    };
  }, [perfume, qr, format]);

  return { source, canvas };
}
