import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { FriendScreen } from "@/components/studio/visitor-screens";
import { PERFUME_CODE } from "@/lib/perfume/model";
import { readPerfume } from "@/lib/perfume/repository";
import { noteNames } from "@/lib/perfume/words";

type Props = { params: Promise<{ code: string }> };

/** Read once for the title and the page. A code typed by hand may be lower case. */
const findPerfume = cache(async (typed: string) => {
  const code = typed.toUpperCase();
  return PERFUME_CODE.test(code) ? readPerfume(code) : null;
});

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
