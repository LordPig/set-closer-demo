import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The shared local URL is 127.0.0.1. Next blocks the dev client from any other host.
  allowedDevOrigins: ["127.0.0.1"],
  agentRules: false,
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
