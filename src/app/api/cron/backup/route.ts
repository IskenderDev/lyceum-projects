import { NextResponse } from "next/server";
import { saveDailyBackup } from "@/lib/backup";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Вызывается по расписанию (Vercel Cron). Нужен заголовок Authorization: Bearer CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Нет доступа" }, { status: 401 });
  }
  const r = await saveDailyBackup();
  await prisma.auditLog.create({ data: { entity: "backup", entityId: "daily", field: "ежедневная копия", newValue: r.key } });
  return NextResponse.json(r);
}
