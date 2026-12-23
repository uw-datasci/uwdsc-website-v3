import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  transpilePackages: ["@uwdsc/ui"],
  experimental: { turbopackFileSystemCacheForBuild: true },
  images: {
    // Default is 4 hours, which re-optimizes every image all month long and burns through
    // Vercel's free transformations. A remote image must change its URL when it is replaced.
    minimumCacheTTL: 60 * 60 * 24 * 31, // 31 days
    remotePatterns: [
      {
        protocol: "https",
        hostname: "tpkibsgwhostzcovlyjf.supabase.co",
        pathname: "/storage/**",
      },
      {
        protocol: "https",
        hostname: "zpyhgjfqstrgoqsdkicc.supabase.co",
        pathname: "/storage/**",
      },
    ],
  },
};

export default nextConfig;
