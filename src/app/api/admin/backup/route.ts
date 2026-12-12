import { NextResponse } from "next/server";
import { getViewer } from "@/lib/access";
import { dumpAll } from "@/lib/backup";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const v = await getViewer();
  if (!v || v.role !== "ADMIN") return NextResponse.json({ error: "Только для администратора" }, { status: 403 });
  const dump = await dumpAll();
  await prisma.auditLog.create({ data: { entity: "backup", entityId: "manual", field: "скачана копия", userId: v.id } });
  const stamp = new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-");
  return new NextResponse(JSON.stringify(dump), {
    headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="backup-${stamp}.json"` },
  });
}
