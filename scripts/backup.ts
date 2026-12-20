
import "dotenv/config";
import { saveDailyBackup } from "../src/lib/backup";
import { prisma } from "../src/lib/db";

saveDailyBackup()
  .then((r) => {
    console.log("Сохранено:", r.key);
    for (const k of r.removed) console.log("Удалена старая копия:", k);
  })
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
