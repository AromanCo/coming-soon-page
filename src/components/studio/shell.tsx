"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { LogoMark } from "./logo";
import { ScreenLink } from "./navigation";
import { Notices } from "./notices";
import { currentScene } from "./scene";
import { Stage } from "./stage";

/** Holds the bottle still while the screens change around it. */
export function Shell({ children }: { children: ReactNode }) {
  const scene = currentScene.use();
  useArrival();

  return (
    <div className="wrap">
      {scene && <Stage scene={scene} />}
      {children}
      <Notices scene={scene} />
    </div>
  );
}

/** A new screen starts at its top, with its title ready for a screen reader. */
function useArrival() {
  const path = usePathname();
  const last = useRef(path);
  const returning = useRef(false);

  useEffect(() => {
    // Back and forward keep the place the browser remembers.
    const onReturn = () => void (returning.current = true);
    window.addEventListener("popstate", onReturn);
    return () => window.removeEventListener("popstate", onReturn);
  }, []);

  useLayoutEffect(() => {
    if (last.current === path) return;
    last.current = path;
    document.documentElement.classList.add("moved");
    if (!returning.current) window.scrollTo({ top: 0, behavior: "instant" });
    returning.current = false;
    document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
  }, [path]);
}

export function TopBar({ children }: { children?: ReactNode }) {
  return (
    <header className="top">
      <ScreenLink className="wm" href="/">
        <LogoMark />
        <span>آرومان</span>
      </ScreenLink>
      {children}
    </header>
  );
}

export const TopLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <ScreenLink className="lnk sm" href={href}>
    {children}
  </ScreenLink>
);
