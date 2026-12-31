import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingIncludes: { '/local/*': ['./site/*'] },
  reactStrictMode: false,
  agentRules: false,
};

export default nextConfig;
