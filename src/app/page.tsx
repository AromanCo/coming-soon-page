import type { Metadata } from "next";
import { SocialLinks } from "@/components/social-links";
import { HomeScreen } from "@/components/studio/home-screen";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function HomePage() {
  return <HomeScreen social={<SocialLinks />} />;
}
