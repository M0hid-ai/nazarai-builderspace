import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cloud Run image (Dockerfile sets NEXT_OUTPUT=standalone). Vercel builds without it.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  cacheComponents: true,
  // /api/screen reads the bundled sample photos from disk instead of having the browser upload them.
  outputFileTracingIncludes: {
    "/api/screen": ["./public/demo/*.jpg"],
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
