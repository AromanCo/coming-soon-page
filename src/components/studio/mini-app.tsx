"use client";

import { useEffect, type ReactNode } from "react";
import { connectTelegram, telegramApp } from "@/lib/mini-app/telegram";
import { PERFUME_CODE } from "@/lib/perfume/model";
import { studio, useStudio } from "@/lib/perfume/store";
import { useGo, useScreen } from "./navigation";

/** Joins the site's screens to the Telegram they were opened in. */
export function MiniApp({ children }: { children: ReactNode }) {
  const app = telegramApp.use();
  const { path } = useScreen();
  const { quiz } = useStudio();
  const go = useGo();
  const home = path === "/";
  const insideQuiz = path === "/quiz" && quiz.index > 0;

  useEffect(() => {
    const connected = connectTelegram();
    telegramApp.set(connected);
    connected?.start();
    return () => telegramApp.set(null);
  }, []);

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

  // A friend's link opens the Mini App at its first screen and says which card it meant.
  const friend = home && app && PERFUME_CODE.test(app.startParam) ? app.startParam : null;
  useEffect(() => {
    if (!friend || !location.search) return;
    go.to(`/c/${friend}`);
  }, [friend, go]);

  useEffect(() => {
    if (!app) return;
    // A new window inside Telegram is a dead end, so it opens the page itself.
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
