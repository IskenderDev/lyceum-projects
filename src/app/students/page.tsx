import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireViewer, contactScope, stripContacts } from "@/lib/access";
import { fullName, lyceumStatusLabel, afterStatusLabel, fmtDate } from "@/lib/labels";
import type { Prisma } from "@/generated/prisma/client";

export const dynamic = "force-dynamic";

export default async function StudentsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const viewer = await requireViewer();
  const scope = await contactScope(viewer);
  const q = (sp.q ?? "").trim().replace(/ё/g, "е");
  const stale = sp.stale === "1" && viewer.role === "ADMIN";
  const status = sp.status ?? "";
  const yearAgo = new Date(Date.now() - 365 * 24 * 3600 * 1000);
  const where: Prisma.StudentWhereInput = {
    AND: [
      ...q.split(/\s+/).filter(Boolean).slice(0, 3).map((w) => ({
        OR: [
          { lastName: { contains: w, mode: "insensitive" as const } },
          { firstName: { contains: w, mode: "insensitive" as const } },
          { group: { contains: w, mode: "insensitive" as const } },
        ],
      })),
      status ? { lyceumStatus: status as Prisma.StudentWhereInput["lyceumStatus"] } : {},
      stale ? { lyceumStatus: "GRADUATE", statusUpdatedAt: { lt: yearAgo } } : {},
    ],
  };
  const rows = await prisma.student.findMany({
    where,
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    take: 300,
    include: { _count: { select: { projects: true } } },
  });
  const students = rows.map((s) => stripContacts(s, scope));
  const staleCount = viewer.role === "ADMIN" ? await prisma.student.count({ where: { lyceumStatus: "GRADUATE", statusUpdatedAt: { lt: yearAgo } } }) : 0;

  return (
    <div className="space-y-4">
      <h1>Студенты</h1>
      {viewer.role === "ADMIN" && staleCount > 0 && !stale && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm" data-testid="stale-banner">
          У {staleCount} выпускников статус не обновлялся больше года.{" "}
          <Link className="link" href="/students?stale=1">Показать их</Link>
        </p>
      )}
      {stale && <p className="text-sm">Показаны выпускники, у которых статус не обновлялся больше 12 месяцев. <Link className="link" href="/students">Показать всех</Link></p>}
      <form className="flex flex-wrap gap-2" method="get">
        <input name="q" defaultValue={sp.q ?? ""} className="input max-w-xs" placeholder="Фамилия, имя или группа" data-testid="students-search" />
        <select name="status" defaultValue={status} className="input w-auto">
          <option value="">Все статусы</option>
          {Object.entries(lyceumStatusLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {stale && <input type="hidden" name="stale" value="1" />}
        <button className="btn-primary">Найти</button>
      </form>
      <p className="muted">Найдено: {students.length}. Контакты видны только своим мастерам и администратору.</p>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left">
            <tr>
              <th className="p-2">ФИО</th>
              <th className="p-2">Группа, выпуск</th>
              <th className="p-2">Статус</th>
              <th className="hidden p-2 sm:table-cell">Обновлён</th>
              <th className="hidden p-2 md:table-cell">Контакты</th>
              <th className="p-2">Проектов</th>
            </tr>
          </thead>
          <tbody>
            {students.map((s) => (
              <tr key={s.id} className="border-t border-slate-100" data-testid="student-row">
                <td className="p-2"><Link className="link" href={`/students/${s.id}`}>{fullName(s)}</Link></td>
                <td className="p-2">{s.group}, {s.gradYear}</td>
                <td className="p-2">{lyceumStatusLabel[s.lyceumStatus]}{s.lyceumStatus === "GRADUATE" ? `: ${afterStatusLabel[s.afterStatus].toLowerCase()}${s.afterPlace ? ` (${s.afterPlace})` : ""}` : ""}</td>
                <td className="hidden p-2 sm:table-cell">{fmtDate(s.statusUpdatedAt)}</td>
                <td className="hidden p-2 md:table-cell">{s.contactsVisible ? [s.phone, s.telegram, s.email].filter(Boolean).join(", ") || "—" : <span className="text-slate-400">скрыты</span>}</td>
                <td className="p-2">{s._count.projects}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!students.length && <p className="p-4 text-sm">Никого не нашли. Проверьте написание или уберите фильтр.</p>}
      </div>
    </div>
  );
}
