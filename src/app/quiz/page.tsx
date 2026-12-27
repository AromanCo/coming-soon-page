import type { Metadata } from "next";
import { QuizScreen } from "@/components/studio/quiz-screen";

export const metadata: Metadata = {
  title: "کمکم کن شروع کنم",
  description: "هفت سؤال کوتاه و تصویری. آخرش سه تا نت داری که عطرت رو باهاشون شروع کنی.",
  alternates: { canonical: "/quiz" },
};

export default function QuizPage() {
  return <QuizScreen />;
}
