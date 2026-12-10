import type { NextConfig } from "next";
import path from "node:path";
import { realpathSync } from "node:fs";

const schemaRoot = realpathSync(
  path.resolve(__dirname, "../../node_modules/@basis/schema"),
);

const nextConfig: NextConfig = {
  experimental: {
    turbopackAdditionalRoots: { basisSchema: { path: schemaRoot } },
  },
  turbopack: {
    root: path.resolve(__dirname, "../../.."),
  },
  allowedDevOrigins: ["192.168.0.23"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "assets.bisz.dev",
        port: "",
        pathname: "/**",
        search: "",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow, noarchive, nosnippet, noimageindex, notranslate, noai, noimageai",
          },
          {
            key: "Referrer-Policy",
            value: "no-referrer",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
