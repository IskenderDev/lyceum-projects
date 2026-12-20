import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["playwright-core", "exceljs", "@prisma/client", "pg"],
  // Архивы Chromium для PDF открываются по пути во время работы, сам сборщик их не находит.
  outputFileTracingIncludes: { "/api/export": ["./node_modules/@sparticuz/chromium/bin/**/*"] },
  experimental: { serverActions: { bodySizeLimit: "25mb" } },
};

export default nextConfig;
