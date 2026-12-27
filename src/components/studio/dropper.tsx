"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { AMOUNT_LEVEL } from "@/lib/bottle/colour";
import { isStill } from "@/lib/motion";
import { AMOUNTS, type Amount } from "@/lib/perfume/model";
import { AMOUNT_WORD } from "@/lib/perfume/words";
import { moveInGroup } from "./shared";

const HEIGHT = 56;
const MIDDLE = HEIGHT / 2;
const LEVELS = [0, 1, 2];
/** Room for the bulb on the left and for the tip on the right. */
const LEFT = 92;
const RIGHT = 104;
const DRAG_STARTS = 5;

/** Where the surface of the liquid stands for an amount: more reaches further left. */
const spot = (width: number, level: number) => width - RIGHT + ((LEFT - width + RIGHT) * level) / 2;

const nearest = (level: number): Amount => AMOUNTS[Math.round(Math.min(2, Math.max(0, level)))];

const tube = (width: number, thick: number, thin: number, tip: number) => {
  const y = MIDDLE;
  return (
    `M58 ${y - thick}H${width - 66}C${width - 48} ${y - thick} ${width - 44} ${y - thin} ${width - 28} ${y - thin}` +
    `H${width - tip}Q${width - tip + 2.5} ${y} ${width - tip} ${y + thin}` +
    `H${width - 28}C${width - 44} ${y + thin} ${width - 48} ${y + thick} ${width - 66} ${y + thick}H58Z`
  );
};

type Props = {
  amount: Amount;
  colour: string;
  labelledBy: string;
  /** The amount under the finger, between the three. */
  onFollow: (level: number) => void;
  /** Settled on one of the three, also when it is the one it started from. */
  onSettle: (amount: Amount) => void;
};

export function Dropper({ amount, colour, labelledBy, onFollow, onSettle }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const liquid = useRef<SVGPathElement>(null);
  const shade = useRef<SVGPathElement>(null);
  const surface = useRef({ x: Number.NaN, speed: 0, target: 0, frame: 0 });
  const drag = useRef<{ from: number; moving: boolean } | null>(null);
  const skipClick = useRef(false);
  const [width, setWidth] = useState(0);
  const [held, setHeld] = useState(false);
  const [under, setUnder] = useState<Amount | null>(null);

  const paint = useCallback(() => {
    const { x, speed } = surface.current;
    // The surface leans back while the liquid runs.
    const lean = Math.max(-13, Math.min(13, speed * 1.1));
    const path = `M${width} 12H${x + lean}C${x + 4 + lean * 0.4} 19 ${x + 4 - lean * 0.4} 37 ${x - lean} 44H${width}Z`;
    liquid.current?.setAttribute("d", path);
    shade.current?.setAttribute("d", path);
  }, [width]);

  const pour = useCallback(
    (level: number, following = false) => {
      const now = surface.current;
      now.target = spot(width, level);
      cancelAnimationFrame(now.frame);
      if (Number.isNaN(now.x) || isStill()) {
        now.x = now.target;
        now.speed = 0;
        paint();
        return;
      }
      const pull = following ? 0.34 : 0.13;
      const calm = following ? 0.52 : 0.8;
      const step = () => {
        now.speed = (now.speed + (now.target - now.x) * pull) * calm;
        now.x += now.speed;
        const still = Math.abs(now.speed) < 0.05 && Math.abs(now.target - now.x) < 0.1;
        if (still) {
          now.x = now.target;
          now.speed = 0;
        }
        paint();
        if (!still) now.frame = requestAnimationFrame(step);
      };
      step();
    },
    [paint, width],
  );

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => {
      surface.current.x = Number.NaN;
      setWidth(element.clientWidth);
    };
    measure();
    const observer = new ResizeObserver(() => element.clientWidth !== width && measure());
    observer.observe(element);
    return () => observer.disconnect();
  }, [width]);

  useLayoutEffect(() => {
    if (width) pour(AMOUNT_LEVEL[amount]);
  }, [amount, pour, width]);

  useEffect(() => {
    const now = surface.current;
    return () => cancelAnimationFrame(now.frame);
  }, []);

  const levelAt = (clientX: number) => {
    const x = clientX - (box.current?.getBoundingClientRect().left ?? 0);
    const [few, much] = [spot(width, 0), spot(width, 2)];
    return Math.min(2.12, Math.max(-0.3, (2 * (x - few)) / (much - few)));
  };

  const onPointerMove = (event: PointerEvent) => {
    const now = drag.current;
    if (!now || !event.buttons) return;
    if (!now.moving && Math.abs(event.clientX - now.from) < DRAG_STARTS) return;
    if (!now.moving) box.current?.setPointerCapture(event.pointerId);
    now.moving = true;
    const level = levelAt(event.clientX);
    pour(level, true);
    onFollow(level);
    setUnder(nearest(level));
  };

  const release = (kept: Amount | null) => {
    const moved = drag.current?.moving;
    drag.current = null;
    setHeld(false);
    setUnder(null);
    if (!moved) return;
    // The browser still sends a click to whatever lies under the finger.
    skipClick.current = true;
    setTimeout(() => void (skipClick.current = false), 50);
    const settled = kept ?? amount;
    pour(AMOUNT_LEVEL[settled]);
    onSettle(settled);
  };

  const y = MIDDLE;
  return (
    <div
      ref={box}
      className={`pip${held ? " held" : ""}`}
      role="radiogroup"
      aria-labelledby={labelledBy}
      onPointerDown={(event) => {
        drag.current = { from: event.clientX, moving: false };
        setHeld(true);
      }}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => release(nearest(levelAt(event.clientX)))}
      onPointerCancel={() => release(null)}
      onPointerLeave={() => !drag.current?.moving && release(null)}
      onKeyDown={(event) => {
        const next = moveInGroup(event);
        if (next?.dataset.amount) onSettle(next.dataset.amount as Amount);
      }}
    >
      <svg aria-hidden="true" width={width || undefined} height={HEIGHT} viewBox={`0 0 ${width || 350} ${HEIGHT}`}>
        {width > 0 && (
          <>
            <defs>
              <clipPath id="glass-inside"><path d={tube(width, 12.5, 1.6, 5)} /></clipPath>
              <linearGradient id="bulb" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="#B8354F" />
                <stop offset=".45" stopColor="#A01F3D" />
                <stop offset="1" stopColor="#6F1228" />
              </linearGradient>
              <linearGradient id="collar" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="#F7F4F3" />
                <stop offset=".35" stopColor="#BDB5B4" />
                <stop offset=".6" stopColor="#E9E4E2" />
                <stop offset="1" stopColor="#8F8686" />
              </linearGradient>
              <linearGradient id="roundness" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="#fff" stopOpacity=".45" />
                <stop offset=".4" stopColor="#fff" stopOpacity="0" />
                <stop offset="1" stopColor="#24161C" stopOpacity=".16" />
              </linearGradient>
            </defs>
            <path d={tube(width, 16, 4, 3)} fill="#fff" fillOpacity=".6" stroke="#64525A" strokeWidth="1.3" strokeLinejoin="round" />
            <g clipPath="url(#glass-inside)">
              <path ref={liquid} fill={colour} />
              <path ref={shade} fill="url(#roundness)" />
            </g>
            {LEVELS.map((level) => (
              <path key={level} d={`M${spot(width, level)} ${y - 16}v7`} stroke="#24161C" strokeOpacity=".5" strokeWidth="1.3" />
            ))}
            <path d={`M66 ${y - 9.5}H${width - 72}`} stroke="#fff" strokeOpacity=".85" strokeWidth="2.4" strokeLinecap="round" />
            <g className="bulb">
              <path
                d={`M50 ${y - 11}C44 ${y - 13} 40 ${y - 18} 28 ${y - 18}C12 ${y - 18} 3 ${y - 10} 3 ${y}S12 ${y + 18} 28 ${y + 18}C40 ${y + 18} 44 ${y + 13} 50 ${y + 11}Z`}
                fill="url(#bulb)"
              />
              <path d={`M15 ${y - 9}C19 ${y - 12.5} 25 ${y - 13} 31 ${y - 12.6}`} stroke="#fff" strokeOpacity=".6" strokeWidth="3" strokeLinecap="round" fill="none" />
            </g>
            <rect x="48" y={y - 17.5} width="13" height="35" rx="3" fill="url(#collar)" />
            <path d={`M54.5 ${y - 16}v32`} stroke="#24161C" strokeOpacity=".18" />
          </>
        )}
      </svg>
      {AMOUNTS.map((option, level) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={(under ?? amount) === option}
          data-amount={option}
          style={{ left: spot(width || 350, level) }}
          onClick={() => !skipClick.current && onSettle(option)}
        >
          <span>{AMOUNT_WORD[option]}</span>
        </button>
      ))}
    </div>
  );
}
