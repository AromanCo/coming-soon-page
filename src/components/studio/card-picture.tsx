"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { drawCard, type CardFormat } from "@/lib/bottle/card-picture";
import { bottle } from "@/lib/bottle/renderer";
import { report } from "@/lib/perfume/client-api";
import type { Perfume } from "@/lib/perfume/model";
import { qrPicture, type QrPicture } from "@/lib/qr";
import { moveInGroup } from "./shared";

const FORMATS: { id: CardFormat; name: string; shape: string }[] = [
  { id: "story", name: "استوری", shape: "r916" },
  { id: "post", name: "پست", shape: "r11" },
];

/** The picture of a perfume in both shapes, its public address and its QR code. */
export function useCard(perfume: Perfume, code: string, first: CardFormat = "story") {
  const [format, setFormat] = useState<CardFormat>(first);
  const [message, setMessage] = useState("");
  const address = `${process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin}/c/${code}`;
  const qr = useMemo(() => qrPicture(address), [address]);
  const picture = useCardPicture(perfume, qr, format);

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

  return {
    address,
    qr,
    source: picture.source,
    format,
    formatName: FORMATS.find(({ id }) => id === format)?.name,
    choose: (next: CardFormat) => {
      setFormat(next);
      setMessage("");
    },
    download,
    message,
    setMessage,
  };
}

export function CardPicture({ card, name }: { card: ReturnType<typeof useCard>; name: string }) {
  return (
    <div className="pc">
      <div className="seg" role="radiogroup" aria-label="اندازهٔ عکس" onKeyDown={(event) => moveInGroup(event)?.click()}>
        {FORMATS.map(({ id, name: label, shape }) => (
          <button key={id} type="button" role="radio" aria-checked={card.format === id} onClick={() => card.choose(id)}>
            <i className={shape} />
            {label}
          </button>
        ))}
      </div>
      {/* A real picture, so a long press saves it even where downloads do not work. */}
      <div className={`story ${card.format}`}>
        {card.source && <img src={card.source} alt={`کارت عطر ${name}`} />}
      </div>
    </div>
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
