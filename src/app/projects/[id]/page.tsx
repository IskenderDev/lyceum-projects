import Link from "next/link";
import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/access";
import { loadFullProjects } from "@/lib/projects";
import { prisma } from "@/lib/db";
import {
  projectTypeLabel, projectStatusLabel, resultKindLabel, eventLevelLabel, studentRoleLabel,
  lyceumStatusLabel, afterStatusLabel, fmtDate,
} from "@/lib/labels";
import { FIELD_LABEL } from "@/lib/audit";
import ProjectActions from "@/components/ProjectActions";
import FileUpload from "@/components/FileUpload";
import { maxFileMb } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireViewer();
  const [p] = await loadFullProjects([id], viewer);
  if (!p) notFound();
  const history = await prisma.auditLog.findMany({
    where: { entity: "project", entityId: id },
    orderBy: { at: "desc" },
    take: 100,
    include: { user: { select: { name: true } } },
  });

  const maxMb = maxFileMb();

  const row = (label: string, value: React.ReactNode) =>
    value ? (
      <div className="grid grid-cols-1 gap-1 border-b border-slate-100 py-2 sm:grid-cols-[200px_1fr]">
        <dt className="text-sm text-slate-500">{label}</dt>
        <dd className="text-sm">{value}</dd>
      </div>
    ) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <Link href="/" className="text-sm text-slate-500 hover:underline">← К списку проектов</Link>
          <h1 className="mt-1" data-testid="project-heading">{p.title}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {projectTypeLabel[p.type]} · {p.topics.map((t) => t.name).join(", ")} · {p.year.label}
          </p>
          {p.archived && <p className="mt-2 inline-block rounded-md bg-amber-100 px-2 py-1 text-sm text-amber-900" data-testid="archived-badge">Проект в архиве</p>}
        </div>
        <ProjectActions id={p.id} canEdit={p.canEdit} isAdmin={viewer.role === "ADMIN"} archived={p.archived} title={p.title} />
      </div>

      <div className="card">
        <dl>
          {row("Тип", projectTypeLabel[p.type])}
          {row("Тематики", p.topics.map((t) => t.name).join(", "))}
          {row("Для кого", p.audiences.map((a) => a.name).join(", "))}
          {row("Вид продукта", p.productKind.name)}
          {row("Мероприятие", p.event ? `${p.event.name} (${eventLevelLabel[p.event.level]}${p.event.date ? `, ${fmtDate(p.event.date)}` : ""})` : null)}
          {row("Результат", [p.resultKind ? resultKindLabel[p.resultKind] : null, p.resultText].filter(Boolean).join(", "))}
          {row("Статус проекта", projectStatusLabel[p.status])}
          {row("Учебный год", p.year.label)}
          {row("Мастер", p.masters.map((m) => m.name).join(", "))}
          {row("Технологии", p.technologies.join(", "))}
          {row("Ключевые слова", p.keywords.join(", "))}
          {row("Публичный", p.isPublic ? "Да, можно показывать в открытом каталоге" : "Нет")}
          {row(
            "Ссылки",
            p.links.length ? (
              <ul>
                {p.links.map((l) => (
                  <li key={l}><a className="link break-all" href={l} target="_blank" rel="noreferrer">{l}</a></li>
                ))}
              </ul>
            ) : null,
          )}
        </dl>
        <h2 className="mt-4">Описание</h2>
        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed" data-testid="project-summary">{p.summary}</p>
      </div>

      <div className="card">
        <h2 className="mb-2">Студенты</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" data-testid="students-table">
            <thead className="text-slate-500">
              <tr>
                <th className="py-1 pr-2">№</th><th className="py-1 pr-2">ФИО</th><th className="py-1 pr-2">Роль</th>
                <th className="py-1 pr-2">Статус в лицее</th><th className="py-1 pr-2">После лицея</th><th className="py-1 pr-2">Контакты</th>
              </tr>
            </thead>
            <tbody>
              {p.students.map((s, i) => (
                <tr key={s.id} className="border-t border-slate-100 align-top">
                  <td className="py-2 pr-2">{i + 1}</td>
                  <td className="py-2 pr-2"><Link className="link" href={`/students/${s.id}`}>{s.name}</Link></td>
                  <td className="py-2 pr-2">{studentRoleLabel[s.role]}</td>
                  <td className="py-2 pr-2">{lyceumStatusLabel[s.lyceumStatus]}</td>
                  <td className="py-2 pr-2">{afterStatusLabel[s.afterStatus]}{s.afterPlace ? ` (${s.afterPlace})` : ""}</td>
                  <td className="py-2 pr-2" data-testid="student-contacts">
                    {s.contactsVisible ? (
                      [s.phone, s.telegram, s.email].filter(Boolean).join(", ") || "—"
                    ) : (
                      <span className="text-slate-400">Скрыты: видят только мастер студента и администратор</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h2 className="mb-2">Файлы</h2>
        {p.files.length === 0 && <p className="muted">Файлов нет.</p>}
        <ul className="space-y-1 text-sm">
          {p.files.map((f) => (
            <li key={f.id}>
              <a className="link" href={`/api/files/${f.id}`}>{f.name}</a> <span className="text-slate-400">({Math.ceil(f.size / 1024)} КБ)</span>
            </li>
          ))}
        </ul>
        {p.canEdit && maxMb > 0 && <FileUpload projectId={p.id} maxMb={maxMb} />}
      </div>

      <div className="card">
        <h2 className="mb-2">История изменений</h2>
        {history.length === 0 && <p className="muted">Изменений пока нет.</p>}
        <ul className="space-y-1 text-sm" data-testid="history">
          {history.map((h) => (
            <li key={h.id}>
              <span className="text-slate-500">{h.at.toLocaleString("ru-RU", { timeZone: "Asia/Bishkek" })}</span> · {h.user?.name ?? "система"} ·{" "}
              <b>{FIELD_LABEL[h.field] ?? h.field}</b>
              {h.field !== "создание" && (
                <>
                  : <span className="text-slate-500 line-through">{(h.oldValue ?? "—").slice(0, 120)}</span> → {(h.newValue ?? "—").slice(0, 120)}
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
