import type { Metadata, Viewport } from "next";
import { preload } from "react-dom";
import "@fontsource-variable/vazirmatn";
import "./site.css";
import { Shell } from "@/components/studio/shell";

const siteUrl = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000");

const title = "آرومان | خودم ساختمش.";
const description =
  "سه تا بو انتخاب کن، اسمش رو خودت بذار. تو ترکیبش کن، ما برات درستش می‌کنیم.";
const cover = {
  url: "/og.jpg",
  width: 1200,
  height: 630,
  alt: "یک شیشهٔ عطر شش‌ضلعی و نوشتهٔ «خودم ساختمش.»",
};

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: { default: title, template: "%s | آرومان" },
  description,
  applicationName: "آرومان",
  keywords: ["آرومان", "ساخت عطر", "عطر شخصی", "عطر سفارشی", "Aroman"],
  openGraph: {
    type: "website",
    locale: "fa_IR",
    siteName: "آرومان",
    title,
    description,
    images: [cover],
  },
  twitter: { card: "summary_large_image", title, description, images: [cover.url] },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#F0EEEF",
  colorScheme: "light",
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // The name on the bottle is the first thing people read.
  preload("/fonts/noto-nastaliq-urdu-fa.woff2", { as: "font", type: "font/woff2", crossOrigin: "anonymous" });

  return (
    <html lang="fa" dir="rtl">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
