/**
 * Ежедневная резервная копия: JSON со всеми данными в storage/backups (или в S3, префикс backups/).
 * Копии старше 30 дней (BACKUP_KEEP_DAYS) удаляются.
 * Запуск вручную: npm run backup. В docker compose это делает сервис backup раз в сутки,
 * на Vercel — расписание из vercel.json вызывает /api/cron/backup.
 */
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
