/* Демо-данные для временного сайта (Vercel). Запускается при сборке, но заполняет базу,
   только если SEED_DEMO=1 и в базе ещё нет ни одного пользователя. Реальные данные не трогает.
   Пароли, не заданные в SEED_*_PASSWORD, создаются случайными и печатаются в лог сборки:
   стандартные пароли из README на открытом сайте использовать нельзя. */
import "dotenv/config";
import { execSync } from "child_process";
import { randomBytes } from "crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

async function main() {
  if (process.env.SEED_DEMO !== "1") return console.log("Демо-данные: пропуск (SEED_DEMO не равен 1).");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  const users = await prisma.user.count();
  await prisma.$disconnect();
  if (users > 0) return console.log(`Демо-данные: пропуск, в базе уже есть пользователи (${users}).`);

  const env = { ...process.env };
  for (const k of ["SEED_ADMIN_PASSWORD", "SEED_MASTER_A_PASSWORD", "SEED_MASTER_B_PASSWORD"])
    env[k] ||= randomBytes(9).toString("base64url");
  console.log("Демо-данные: база пустая, заполняю. Пароли ниже сохраните, в лог они больше не попадут.");
  execSync("npx tsx prisma/seed.ts", { stdio: "inherit", env });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
