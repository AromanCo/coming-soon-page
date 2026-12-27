import type { Metadata } from "next";
import { ResultScreen } from "@/components/studio/quiz-screen";

export const metadata: Metadata = { title: "نتیجهٔ آزمون", robots: { index: false } };

export default function QuizResultPage() {
  return <ResultScreen />;
}
