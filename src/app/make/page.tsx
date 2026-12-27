import type { Metadata } from "next";
import { MakeScreen } from "@/components/studio/make-screen";

export const metadata: Metadata = {
  title: "عطرت رو بساز",
  description: "سه تا نت انتخاب کن، کم و زیادشون کن و اسمش رو روی شیشه بنویس.",
  alternates: { canonical: "/make" },
};

export default function MakePage() {
  return <MakeScreen />;
}
