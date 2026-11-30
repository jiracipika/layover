import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @layover/core ships raw TypeScript sources; Next compiles them here.
  transpilePackages: ["@layover/core"],

  // Wallet artwork and Apple's WWDR certificate are read from disk at request
  // time, so they must be pulled into the serverless function explicitly.
  // (The artwork lives outside app/ and public/ so it is not served on its own.)
  outputFileTracingIncludes: {
    "/api/wallet/pass": ["./wallet-assets/**/*", "./lib/apple-wwdr-g4.pem"],
    "/api/wallet/status": ["./wallet-assets/**/*", "./lib/apple-wwdr-g4.pem"],
  },
};

export default nextConfig;
