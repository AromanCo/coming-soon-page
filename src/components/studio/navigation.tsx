"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, type ComponentProps } from "react";

/**
 * The same screens live on the site and, under this address, inside Telegram.
 * Screens name each other by their address on the site.
 */
const MINI_APP = "/mini/telegram";

/**
 * The way back inside Telegram. Its web client keeps the browser's history
 * for itself, so there every screen replaces the last one and this remembers it.
 */
let trail: string[] = [];

function remember(from: string, to: string) {
  const seen = trail.indexOf(to);
  if (to === "/") trail = [];
  else trail = seen >= 0 ? trail.slice(0, seen) : [...trail, from];
}

/** Where the visitor is, by the site's own addresses, and what comes before them here. */
export function useScreen() {
  const pathname = usePathname();
  const base = pathname === MINI_APP || pathname.startsWith(`${MINI_APP}/`) ? MINI_APP : "";
  return { base, path: pathname.slice(base.length) || "/" };
}

const addressOf = (base: string, screen: string) => (base && screen === "/" ? base : base + screen);

export function useGo() {
  const router = useRouter();
  const { base, path } = useScreen();

  return useMemo(
    () => ({
      to(screen: string) {
        if (!base) return router.push(screen);
        remember(path, screen);
        router.replace(addressOf(base, screen));
      },
      /** For a screen that has nothing to show; it is not a place to come back to. */
      instead: (screen: string) => router.replace(addressOf(base, screen)),
      /** Only for a Mini App. On the site the browser does this. */
      back: () => router.replace(addressOf(base, trail.pop() ?? "/")),
    }),
    [router, base, path],
  );
}

type ScreenLinkProps = Omit<ComponentProps<typeof Link>, "href" | "replace"> & { href: string };

export function ScreenLink({ href, onNavigate, ...rest }: ScreenLinkProps) {
  const { base, path } = useScreen();
  if (!base) return <Link href={href} onNavigate={onNavigate} {...rest} />;
  return (
    <Link
      {...rest}
      href={addressOf(base, href)}
      replace
      onNavigate={(event) => {
        remember(path, href);
        onNavigate?.(event);
      }}
    />
  );
}
