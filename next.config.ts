import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    // Next also exposes its built-in error document at this address.
    return { beforeFiles: [{ source: "/_global-error", destination: "/500" }], afterFiles: [], fallback: [] };
  },
  experimental: {
    agentFeedback: true,
    serverActions: { bodySizeLimit: "4mb" },
  },
  logging: {
    incomingRequests: { ignore: [/^\/auth\/(?:confirm|recovery)(?:\/|\?|$)/] },
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "globals.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
