import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getViewer } from "@/lib/access";
import { getStored } from "@/lib/storage";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await getViewer();
  if (!v) return NextResponse.json({ error: "Нужно войти" }, { status: 401 });
  const f = await prisma.projectFile.findUnique({ where: { id } });
  if (!f) return NextResponse.json({ error: "Файл не найден" }, { status: 404 });
  const body = await getStored(f.key);
  return new NextResponse(new Uint8Array(body), {
    headers: { "Content-Type": f.mime, "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}` },
  });
}
