import { execSync } from "child_process";

export default async function globalSetup() {
  // Свежие данные из сида перед каждым прогоном.
  execSync("npx tsx prisma/seed.ts", { stdio: "inherit" });
}
