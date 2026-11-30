import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  experimental: { serverComponentsHmrCache: false },
  turbopack: {
    root: path.resolve(__dirname, "../../.."),
  },
  allowedDevOrigins: ["192.168.0.23"],
  logging: {
    incomingRequests: { ignore: [/\/api\/auth\/callback/] },
  },
};

export default nextConfig;
