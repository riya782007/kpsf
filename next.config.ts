import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Server Actions / API routes handle large PDF uploads
  experimental: {
    serverActions: {
      bodySizeLimit: "25mb",
    },
  },
};

export default nextConfig;
