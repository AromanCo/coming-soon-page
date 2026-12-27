"use client";

import { useEffect, type ReactNode } from "react";
import { connect, messengerApp } from "@/lib/mini-app/messenger";
import type { Messenger } from "@/lib/mini-app/names";
import { studio, useStudio } from "@/lib/perfume/store";
import { useGo, useScreen } from "./navigation";

/** Joins the site's screens to the messenger they were opened in. */
export function MiniApp({ messenger, children }: { messenger: Messenger; children: ReactNode }) {
  const app = messengerApp.use();
  const { path } = useScreen();
  const { quiz } = useStudio();
  const go = useGo();
  const home = path === "/";
  const insideQuiz = path === "/quiz" && quiz.index > 0;

  useEffect(() => {
    const connected = connect(messenger);
    messengerApp.set(connected);
    connected?.start();
    return () => messengerApp.set(null);
  }, [messenger]);

  useEffect(() => {
    app?.showBack(!home);
  }, [app, home]);

  useEffect(
    () =>
      app?.onBack(() => {
        if (insideQuiz) studio.back();
        else go.back();
      }),
    [app, go, insideQuiz],
  );

  useEffect(() => {
    if (!app) return;
    // A new window inside a messenger is a dead end, so it opens the page itself.
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[target=_blank]") : null;
      if (!link) return;
      event.preventDefault();
      app.openLink(link.href);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [app]);

  return children;
}
