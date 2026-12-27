import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FriendScreen } from "@/components/studio/visitor-screens";
import { noteNames } from "@/lib/perfume/words";
import { findPerfume } from "./find-perfume";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const perfume = await findPerfume(code).catch(() => null);
  if (!perfume) return { title: "کارت عطر", robots: { index: false } };

  const title = `«${perfume.name}»`;
  const description = `${noteNames(perfume)}. یکی از دوستات اینو ساخته؛ تو هم مال خودت رو بساز.`;
  return {
    title,
    description,
    robots: { index: false },
    openGraph: { title, description, images: ["/og.jpg"] },
    twitter: { card: "summary_large_image", title, description, images: ["/og.jpg"] },
  };
}

export default async function FriendPage({ params }: Props) {
  const { code } = await params;
  const perfume = await findPerfume(code);
  if (!perfume) notFound();
  return <FriendScreen perfume={perfume} />;
}
