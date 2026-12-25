import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The password check in src/proxy.ts sits in front of recording uploads; its default limit is 10 MB.
  experimental: { proxyClientMaxBodySize: "100mb" },
  async headers() {
    return [
      {
        // These films rarely change; rename a file when it does.
        source: "/media/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400" },
        ],
      },
    ];
  },
};

export default nextConfig;
