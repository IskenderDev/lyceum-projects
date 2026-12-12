import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getViewer } from "@/lib/access";

/** Подсказка уже существующих тегов при вводе. */
export async function GET(req: Request) {
  const v = await getViewer();
  if (!v) return NextResponse.json({ error: "Нужно войти" }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const kind = sp.get("kind") === "TECH" ? "TECH" : "KEYWORD";
  const q = (sp.get("q") ?? "").trim();
  const rows = await prisma.tag.findMany({
    where: { kind, ...(q ? { name: { contains: q, mode: "insensitive" as const } } : {}) },
    take: 10,
    orderBy: { name: "asc" },
    select: { name: true },
  });
  return NextResponse.json(rows.map((r) => r.name));
}
