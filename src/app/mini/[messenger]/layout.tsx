import type { Metadata } from "next";
import type { ReactNode } from "react";
import { MiniApp } from "@/components/studio/mini-app";
import { BALE_SCRIPT } from "@/lib/mini-app/bale";
import type { Messenger } from "@/lib/mini-app/names";

export const metadata: Metadata = { robots: { index: false } };

type Props = { children: ReactNode; params: Promise<{ messenger: string }> };

/** The site as a Mini App, opened by the AROMAN bot in Telegram or Bale. */
export default async function MiniAppLayout({ children, params }: Props) {
  const { messenger } = await params;
  return (
    <>
      {/* Not async: it reads the launch data from the address before any screen changes it. */}
      {messenger === "bale" && <script src={BALE_SCRIPT} />}
      <MiniApp messenger={messenger as Messenger}>{children}</MiniApp>
    </>
  );
}
