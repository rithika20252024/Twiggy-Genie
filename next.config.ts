import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  serverExternalPackages: ["bcryptjs"],
  // Fix "inferred workspace root" warning when nested inside ~/Downloads
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;
