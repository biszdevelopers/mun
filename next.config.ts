import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
};

export default nextConfig;
