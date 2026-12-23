import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  transpilePackages: ["@uwdsc/ui"],
  experimental: { turbopackFileSystemCacheForBuild: true },
  images: {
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
