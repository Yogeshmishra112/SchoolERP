import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The Docker image (school-ui/Dockerfile) sets NEXT_OUTPUT=standalone: a self-contained server.js, no node_modules.
  // Local builds keep the normal output (standalone needs symlink rights on Windows).
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  cacheComponents: true,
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
