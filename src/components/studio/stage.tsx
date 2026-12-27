"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { EMPTY } from "@/lib/bottle/colour";
import { NAME_HINT, nameSize } from "@/lib/bottle/label";
import { bottle } from "@/lib/bottle/renderer";
import { EASE, isStill, isWide } from "@/lib/motion";
import { NAME_MAX } from "@/lib/perfume/model";
import { studio, useStudio } from "@/lib/perfume/store";
import { nameFocused, nameInputId } from "./notices";
import { stageLight, takeOff, type Scene } from "./scene";

/** Widths of the stage in CSS, and where the middle of the bottle is in it. */
const STAGE = { wide: { width: 1060, centre: 696.6 }, narrow: { width: 660, centre: 433.6 } };

const clamp = (low: number, value: number, high: number) => Math.min(high, Math.max(low, value));

/** The bottle gives way to the words: smaller on short phones, aside on a wide screen. */
function place(scene: Scene, height: number) {
  const width = window.innerWidth;
  if (isWide()) {
    const [x, y, scale] =
      scene.screen === "home" ? [-146, 70, 1] : scene.screen === "quiz" ? [-250, -150, 1] : [-160, 40, 0.98];
    return { x: x + (width - 1440) * 0.42, y, scale: scale * (width < 1280 ? 0.86 : 1), words: 0 };
  }

  const shift = (width - 390) / 2;
  if (scene.screen === "quiz") return { x: -194 + shift, y: height < 800 ? -206 : -176, scale: 0.82, words: 0 };
  if (scene.screen === "home") {
    const words = document.querySelector<HTMLElement>(".hero > div")?.offsetHeight ?? 280;
    const scale = clamp(0.52, (Math.max(height, 560) - words - 114) / 340, 1);
    return { x: 200 - 433.6 * scale + shift, y: 70 - 46 * scale, scale, words: 0 };
  }
  const roomy = scene.screen === "result" || scene.screen === "lost" || (scene.screen === "save" && scene.dimmed);
  const scale = roomy
    ? clamp(0.54, 0.84 - (844 - height) * 0.00167, 0.84)
    : clamp(0.62, (0.84 * height) / 844, 0.84);
  return { x: 199 - 433.6 * scale + shift, y: 22, scale, words: Math.round(24 + 386 * scale) };
}

export function Stage({ scene }: { scene: Scene }) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const probe = useRef<HTMLDivElement>(null);
  const [arrived, setArrived] = useState(false);
  const [fonts, setFonts] = useState(false);
  const scenes = useRef(scene);
  const liquid = JSON.stringify(scene.liquid);
  const position = [scene.screen, scene.layout, scene.dimmed, fonts].join("/");

  useLayoutEffect(() => {
    scenes.current = scene;
  });

  // Declared before the position, so a new canvas already shows the last light.
  useLayoutEffect(() => {
    stageLight.attach(canvas.current);
    if (bottle.ready) stageLight.redraw();
    return () => stageLight.attach(null);
  }, []);

  useLayoutEffect(() => {
    const stand = (move: boolean) => {
      const element = stage.current;
      if (!element) return;
      const root = document.documentElement;
      // Measured in svh: it does not change while a phone hides its address bar.
      const height = probe.current?.clientHeight || window.innerHeight;
      root.classList.toggle("short", !isWide() && height < 800);

      const size = isWide() ? STAGE.wide : STAGE.narrow;
      const from = takeOff.get();
      takeOff.set(null);
      const before = from
        ? `translate(${from.x}px, ${from.y}px) scale(${from.width / size.width})`
        : element.style.getPropertyValue("--x") && getComputedStyle(element).transform;

      const { x, y, scale, words } = place(scenes.current, height);
      element.style.setProperty("--x", `${x}px`);
      element.style.setProperty("--y", `${y}px`);
      element.style.setProperty("--s", String(scale));
      root.style.setProperty("--hx", `${Math.round(x + size.centre * scale)}px`);
      root.style.setProperty("--pt", `${words}px`);

      const after = getComputedStyle(element).transform;
      if (move && before && before !== after && !isStill()) {
        element.animate([{ transform: before }, { transform: after }], { duration: 900, easing: EASE });
      }
    };

    stand(true);
    let width = window.innerWidth;
    const onResize = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      stand(false);
      stageLight.redraw();
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [position]);

  useEffect(() => {
    void Promise.all([
      document.fonts.load('400 40px "Noto Nastaliq Urdu"', "خ"),
      document.fonts.load('300 40px "Vazirmatn Variable"', "خ"),
    ]).finally(() => setFonts(true));

    let first = true;
    return bottle.subscribe(() => {
      setArrived(true);
      if (!first || stageLight.shown) {
        stageLight.redraw();
      } else {
        // The empty bottle comes first, then its colours rise.
        stageLight.start(EMPTY);
        stageLight.prepare({ duration: 1500 });
        stageLight.change(scenes.current.liquid, scenes.current.dimmed);
      }
      first = false;
    });
  }, []);

  useEffect(() => {
    stageLight.change(JSON.parse(liquid) as number[], scene.dimmed);
  }, [liquid, scene.dimmed]);

  return (
    <>
      <div ref={probe} className="probe" aria-hidden="true" />
      <div ref={stage} id="stage" className={`stage${arrived ? "" : " waiting"}`}>
        <canvas ref={canvas} aria-hidden="true" />
        {scene.editable ? <NameField /> : <Label name={scene.name} />}
      </div>
    </>
  );
}

const sized = (name: string) => ({ "--ns": nameSize(name).toFixed(4) }) as CSSProperties;

export function Label({ name }: { name: string }) {
  return (
    <span className="label" style={sized(name)}>
      <b>{name}</b>
    </span>
  );
}

function NameField() {
  const { draft } = useStudio();
  const router = useRouter();
  const path = usePathname();

  return (
    <div className="label edit" style={sized(draft.name)}>
      <input
        id={nameInputId}
        aria-label="اسم روی شیشه"
        autoComplete="off"
        enterKeyHint="done"
        maxLength={NAME_MAX}
        placeholder={NAME_HINT}
        value={draft.name}
        onChange={(event) => studio.rename(event.target.value)}
        onFocus={() => nameFocused.set(true)}
        onBlur={() => nameFocused.set(false)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.currentTarget.blur();
          if (path === "/") router.push("/make");
        }}
      />
    </div>
  );
}
