import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        // Telegram's and Bale's web clients show the Mini App in a frame. The
        // server in front names the two of them (deploy/nginx/aroman-afra.conf.example).
        source: "/((?!mini/).*)",
        headers: [{ key: "X-Frame-Options", value: "DENY" }],
      },
      {
        // The artwork. A new version needs a new file name.
        source: "/:folder(bottle|quiz|brand|fonts)/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=2592000" }],
      },
    ];
  },
};

export default nextConfig;
