import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Docs as plain Markdown for coding agents: /docs/queues.md → src/app/llms/[slug]/route.ts
  async rewrites() {
    return [{ source: "/docs/:slug([a-z0-9-]+)\\.md", destination: "/llms/:slug" }];
  },
  partialPrefetching: true,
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
