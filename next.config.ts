import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["bcryptjs"],
  // Prevents "inferred workspace root" lockfile warning on machines
  // where this repo is nested inside a directory that has another package-lock.json
  outputFileTracingRoot: __dirname,
};

export default nextConfig;
