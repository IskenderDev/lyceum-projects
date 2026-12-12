import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getViewer } from "@/lib/access";
import { fullName, lyceumStatusLabel } from "@/lib/labels";

/** Поиск студента по ФИО для подсказки в форме. Контакты не возвращаются. */
export async function GET(req: Request) {
  const v = await getViewer();
  if (!v) return NextResponse.json({ error: "Нужно войти" }, { status: 401 });
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().replace(/ё/g, "е");
  if (q.length < 2) return NextResponse.json([]);
  const words = q.split(/\s+/).slice(0, 3);
  const rows = await prisma.student.findMany({
    where: {
      AND: words.map((w) => ({
        OR: [
          { lastName: { contains: w, mode: "insensitive" as const } },
          { firstName: { contains: w, mode: "insensitive" as const } },
          { middleName: { contains: w, mode: "insensitive" as const } },
        ],
      })),
    },
    take: 10,
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    select: { id: true, lastName: true, firstName: true, middleName: true, group: true, gradYear: true, lyceumStatus: true },
  });
  return NextResponse.json(
    rows.map((s) => ({ id: s.id, name: fullName(s), group: s.group, gradYear: s.gradYear, status: lyceumStatusLabel[s.lyceumStatus] })),
  );
}
