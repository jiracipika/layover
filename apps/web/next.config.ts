import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @layover/core ships raw TypeScript sources; Next compiles them here.
  transpilePackages: ["@layover/core"],
};

export default nextConfig;
