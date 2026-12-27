import type { ReactNode } from "react";
import PrivacyPage from "@/app/privacy/page";
import { SocialLinks } from "@/components/social-links";
import { CardScreen } from "@/components/studio/card-screen";
import { HomeScreen } from "@/components/studio/home-screen";
import { MakeScreen } from "@/components/studio/make-screen";
import { QuizScreen, ResultScreen } from "@/components/studio/quiz-screen";
import { SaveScreen } from "@/components/studio/save-screen";

const SCREENS: Record<string, ReactNode> = {
  "": <HomeScreen social={<SocialLinks />} />,
  quiz: <QuizScreen />,
  "quiz/result": <ResultScreen />,
  make: <MakeScreen />,
  save: <SaveScreen />,
  card: <CardScreen />,
  privacy: <PrivacyPage />,
};

export const dynamicParams = false;

export const generateStaticParams = () =>
  Object.keys(SCREENS).map((screen) => ({ screen: screen ? screen.split("/") : [] }));

export default async function MiniAppPage({ params }: { params: Promise<{ screen?: string[] }> }) {
  const { screen = [] } = await params;
  return SCREENS[screen.join("/")];
}
