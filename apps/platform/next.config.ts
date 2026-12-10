import type { NextConfig } from "next";
import path from "node:path";
import { realpathSync } from "node:fs";

const schemaRoot = realpathSync(
  path.resolve(__dirname, "../../node_modules/@basis/schema"),
);

const nextConfig: NextConfig = {
  experimental: {
    serverComponentsHmrCache: false,
    turbopackAdditionalRoots: { basisSchema: { path: schemaRoot } },
  },
  turbopack: {
    root: path.resolve(__dirname, "../../.."),
  },
  allowedDevOrigins: ["192.168.0.23"],
  logging: {
    incomingRequests: { ignore: [/\/api\/auth\/callback/] },
  },
  async redirects() {
    return [
      { source: "/applications", destination: "/forms/registration", statusCode: 301 },
      { source: "/api/applications/:path*", destination: "/api/forms/:path*", permanent: true },
    ];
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
