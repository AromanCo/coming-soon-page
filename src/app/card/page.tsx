import type { Metadata } from "next";
import { CardScreen } from "@/components/studio/card-screen";

export const metadata: Metadata = { title: "کارت عطرت", robots: { index: false } };

export default function CardPage() {
  return <CardScreen />;
}
