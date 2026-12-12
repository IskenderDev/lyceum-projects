import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["playwright-core", "exceljs", "@prisma/client", "pg"],
  experimental: { serverActions: { bodySizeLimit: "25mb" } },
};

export default nextConfig;
