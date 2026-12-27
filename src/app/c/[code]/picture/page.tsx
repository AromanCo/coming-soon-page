import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PictureScreen } from "@/components/studio/picture-screen";
import { findPerfume } from "../find-perfume";

export const metadata: Metadata = { title: "عکس کارت عطر", robots: { index: false } };

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ shape?: string | string[] }> };

export default async function PicturePage({ params, searchParams }: Props) {
  const [{ code }, { shape }] = await Promise.all([params, searchParams]);
  const perfume = await findPerfume(code);
  if (!perfume) notFound();
  return <PictureScreen perfume={perfume} code={code.toUpperCase()} shape={shape === "post" ? "post" : "story"} />;
}
