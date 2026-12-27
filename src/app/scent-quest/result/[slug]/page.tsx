import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MoodScreen } from "@/components/studio/visitor-screens";
import { QUIZ } from "@/lib/perfume/catalog";

type Props = { params: Promise<{ slug: string }> };

const findMood = (slug: string) => QUIZ.moods.find((mood) => mood.slug === slug);

export const generateStaticParams = () => QUIZ.moods.map(({ slug }) => ({ slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const mood = findMood(slug);
  if (!mood) return { title: "نتیجهٔ آزمون" };

  const title = `نتیجهٔ من «${mood.title}» شد`;
  const description = "هفت سؤال کوتاه و تصویری. ببین آزمون به تو چی می‌گه.";
  return {
    title,
    description,
    alternates: { canonical: `/scent-quest/result/${slug}` },
    openGraph: { title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}

/** Results shared from the first quiz keep working; the names and addresses are the same. */
export default async function SharedResultPage({ params }: Props) {
  const mood = findMood((await params).slug);
  if (!mood) notFound();
  return <MoodScreen mood={mood} />;
}
