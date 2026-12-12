import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireViewer, contactScope, stripContacts, canEditStudent } from "@/lib/access";
import { fullName, lyceumStatusLabel, afterStatusLabel, studentRoleLabel, fmtDate } from "@/lib/labels";
import StudentEditor from "@/components/StudentEditor";

export const dynamic = "force-dynamic";

export default async function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireViewer();
  const raw = await prisma.student.findUnique({
    where: { id },
    include: {
      history: { orderBy: { changedAt: "desc" }, include: { changedBy: { select: { name: true } } } },
      projects: { include: { project: { select: { id: true, title: true, archivedAt: true, year: { select: { label: true } } } } } },
    },
  });
  if (!raw) notFound();
  const s = stripContacts(raw, await contactScope(viewer));
  const canEdit = await canEditStudent(viewer, id);
  const status = (x: { lyceumStatus: keyof typeof lyceumStatusLabel; afterStatus: keyof typeof afterStatusLabel; afterPlace: string | null }) =>
    `${lyceumStatusLabel[x.lyceumStatus]}, ${afterStatusLabel[x.afterStatus].toLowerCase()}${x.afterPlace ? ` (${x.afterPlace})` : ""}`;

  return (
    <div className="space-y-4">
      <Link href="/students" className="text-sm text-slate-500 hover:underline">← К списку студентов</Link>
      <h1 data-testid="student-heading">{fullName(s)}</h1>
      <div className="card space-y-1 text-sm">
        <p>Группа: {s.group}, год выпуска {s.gradYear}</p>
        <p data-testid="student-status">Сейчас: {status(s)}, с {fmtDate(s.statusUpdatedAt)}</p>
        <p>Согласие на обработку данных: {s.consent ? `есть${s.consentDate ? ` от ${fmtDate(s.consentDate)}` : ""}${s.consentByParent ? ", от родителя" : ""}` : "нет"}</p>
        <p data-testid="student-contacts">
          Контакты:{" "}
          {s.contactsVisible ? [s.phone, s.telegram, s.email].filter(Boolean).join(", ") || "не указаны" : "скрыты. Их видят только мастер студента и администратор."}
        </p>
      </div>

      {canEdit && (
        <StudentEditor
          id={s.id}
          status={{ lyceumStatus: s.lyceumStatus, afterStatus: s.afterStatus, afterPlace: s.afterPlace ?? "" }}
          info={{
            lastName: s.lastName, firstName: s.firstName, middleName: s.middleName ?? "", group: s.group, gradYear: String(s.gradYear),
            phone: s.phone ?? "", telegram: s.telegram ?? "", email: s.email ?? "", consent: s.consent, consentByParent: s.consentByParent,
          }}
        />
      )}

      <section className="card">
        <h2 className="mb-2">История статусов</h2>
        <ul className="space-y-1 text-sm" data-testid="status-history">
          <li className="font-medium">с {fmtDate(s.statusUpdatedAt)}: {status(s)} (текущий)</li>
          {s.history.map((h) => (
            <li key={h.id} data-testid="status-history-item">
              с {fmtDate(h.validFrom)} по {fmtDate(h.changedAt)}: {status(h)}
              {h.changedBy ? <span className="text-slate-500"> — изменил(а) {h.changedBy.name}</span> : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2 className="mb-2">Проекты</h2>
        <ul className="space-y-1 text-sm">
          {s.projects.map((p) => (
            <li key={p.project.id}>
              <Link className="link" href={`/projects/${p.project.id}`}>{p.project.title}</Link> · {p.project.year.label} · {studentRoleLabel[p.role]}
              {p.project.archivedAt ? " (в архиве)" : ""}
            </li>
          ))}
          {!s.projects.length && <li>Пока нет проектов.</li>}
        </ul>
      </section>
    </div>
  );
}
