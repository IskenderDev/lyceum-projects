import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/access";
import { fmtDate } from "@/lib/labels";
import AdminNav from "@/components/AdminNav";

export const dynamic = "force-dynamic";

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const [projects, archived, students, users, log] = await Promise.all([
    prisma.project.count({ where: { archivedAt: null } }),
    prisma.project.count({ where: { archivedAt: { not: null } } }),
    prisma.student.count(),
    prisma.user.count(),
    prisma.auditLog.findMany({ orderBy: { at: "desc" }, take: 60, include: { user: { select: { name: true } } } }),
  ]);
  return (
    <div>
      <AdminNav active="/admin" msg={sp.msg} />
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card space-y-2">
          <h2>Что в базе</h2>
          <p className="text-sm">Проектов: {projects} (в архиве ещё {archived}), студентов: {students}, пользователей: {users}.</p>
          <a className="btn" href="/api/export?format=xlsx&view=table&archive=1&title=Все проекты">Выгрузить все проекты в Excel</a>
        </section>
        <section className="card space-y-2">
          <h2>Резервная копия</h2>
          <p className="text-sm">Копия всей базы в одном файле. Каждую ночь копия делается сама и хранится 30 дней. Как восстановить, написано в README.</p>
          <a className="btn-primary" href="/api/admin/backup" data-testid="backup-now">Скачать резервную копию сейчас</a>
        </section>
      </div>
      <section className="card mt-4 overflow-x-auto">
        <h2 className="mb-2">Журнал изменений (последние 60)</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500"><tr><th className="p-1">Когда</th><th className="p-1">Кто</th><th className="p-1">Что</th><th className="p-1">Поле</th><th className="p-1">Было → стало</th></tr></thead>
          <tbody>
            {log.map((l) => (
              <tr key={l.id} className="border-t border-slate-100">
                <td className="p-1 whitespace-nowrap">{fmtDate(l.at)} {l.at.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bishkek" })}</td>
                <td className="p-1">{l.user?.name ?? "система"}</td>
                <td className="p-1">{l.entity}</td>
                <td className="p-1">{l.field}</td>
                <td className="p-1 max-w-md truncate">{[l.oldValue, l.newValue].filter(Boolean).join(" → ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
