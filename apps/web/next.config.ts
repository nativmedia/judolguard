import path from "node:path";
import { config as muatEnv } from "dotenv";
import type { NextConfig } from "next";

// Satu file .env di root monorepo untuk web, worker, dan skrip. Next sendiri hanya membaca
// .env* di apps/web (dan itu dimuat lebih dulu). dotenv tidak menimpa variabel yang sudah ada,
// jadi env dari platform hosting dan apps/web/.env.local tetap menang.
muatEnv({ path: path.resolve(process.cwd(), "../../.env"), quiet: true });

const nextConfig: NextConfig = {
  // Paket workspace ditulis dalam TypeScript (tanpa build), jadi ditranspilasi oleh Next.
  transpilePackages: ["@judolguard/core", "@judolguard/db", "@judolguard/youtube"],
  poweredByHeader: false,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "yt3.ggpht.com" },
      { protocol: "https", hostname: "yt3.googleusercontent.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
