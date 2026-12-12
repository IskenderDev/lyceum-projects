import { prisma } from "@/lib/db";

/** Порядок таблиц важен для восстановления: сначала то, на что ссылаются другие. */
export const BACKUP_TABLES = [
  "user", "invite", "topic", "audience", "productKind", "industry", "academicYear", "event", "tag",
  "student", "studentStatusHistory", "project", "projectTopic", "projectAudience", "projectTag",
  "projectMaster", "projectStudent", "projectFile", "auditLog", "savedSelection", "projectDraft",
] as const;

type AnyModel = { findMany: () => Promise<unknown[]>; createMany: (a: { data: unknown[] }) => Promise<unknown>; deleteMany: () => Promise<unknown> };
const model = (name: string) => (prisma as unknown as Record<string, AnyModel>)[name];

export async function dumpAll() {
  const data: Record<string, unknown[]> = {};
  for (const t of BACKUP_TABLES) data[t] = await model(t).findMany();
  return { format: "lyceum-projects-backup", version: 1, createdAt: new Date().toISOString(), data };
}

/** Полностью заменяет данные в базе содержимым копии. */
export async function restoreAll(backup: { format?: string; data: Record<string, unknown[]> }) {
  if (backup.format !== "lyceum-projects-backup") throw new Error("Это не файл резервной копии реестра проектов");
  await prisma.$transaction(
    async (tx) => {
      const m = (name: string) => (tx as unknown as Record<string, AnyModel>)[name];
      for (const t of [...BACKUP_TABLES].reverse()) await m(t).deleteMany();
      for (const t of BACKUP_TABLES) {
        const rows = backup.data[t] ?? [];
        for (let i = 0; i < rows.length; i += 500) await m(t).createMany({ data: rows.slice(i, i + 500) });
      }
    },
    { timeout: 600_000 },
  );
}

/**
 * Ежедневная копия в хранилище файлов (папка storage/backups или S3, префикс backups/).
 * Копии старше BACKUP_KEEP_DAYS (по умолчанию 30) дней удаляются.
 */
export async function saveDailyBackup(now = new Date()) {
  const { putStored, listStored, deleteStored } = await import("./storage");
  const day = now.toISOString().slice(0, 10);
  const key = `backups/backup-${day}.json`;
  await putStored(key, Buffer.from(JSON.stringify(await dumpAll())), "application/json");
  const keepDays = Number(process.env.BACKUP_KEEP_DAYS || 30);
  const cutoff = new Date(now.getTime() - keepDays * 86400000).toISOString().slice(0, 10);
  const removed: string[] = [];
  for (const k of await listStored("backups/")) {
    const d = k.match(/backup-(\d{4}-\d{2}-\d{2})\.json$/)?.[1];
    if (d && d < cutoff) {
      await deleteStored(k);
      removed.push(k);
    }
  }
  return { key, removed };
}
