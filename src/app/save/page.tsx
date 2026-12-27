import type { Metadata } from "next";
import { SaveScreen } from "@/components/studio/save-screen";

export const metadata: Metadata = { title: "نگهش دار", robots: { index: false } };

export default function SavePage() {
  return <SaveScreen />;
}
