import type { MetadataRoute } from "next";

const PAGES = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/make", changeFrequency: "monthly", priority: 0.8 },
  { path: "/quiz", changeFrequency: "monthly", priority: 0.8 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.4 },
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  return PAGES.map(({ path, ...page }) => ({ url: new URL(path, siteUrl).toString(), ...page }));
}
