import type { Metadata } from "next";
import type { ReactNode } from "react";
import { MiniApp } from "@/components/studio/mini-app";

export const metadata: Metadata = { robots: { index: false } };

/** The site as a Mini App, opened by the AROMAN bot in Telegram. */
export default function MiniAppLayout({ children }: { children: ReactNode }) {
  return <MiniApp>{children}</MiniApp>;
}
