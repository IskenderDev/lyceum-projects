import { prisma } from "@/lib/db";
import { contactScope, stripContacts, type Viewer } from "@/lib/access";
import { fullName } from "@/lib/labels";

const listInclude = {
  topics: { include: { topic: true } },
  year: true,
  event: true,
  masters: { include: { user: { select: { id: true, name: true } } } },
  students: {
    include: {
      student: { select: { id: true, lastName: true, firstName: true, middleName: true, lyceumStatus: true, afterStatus: true, afterPlace: true } },
    },
  },
  productKind: true,
} as const;

/** Данные для списка. Контакты студентов в список не попадают вообще. */
export async function loadListCards(ids: string[]) {
  if (!ids.length) return [];
  const rows = await prisma.project.findMany({ where: { id: { in: ids } }, include: listInclude });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids
    .map((id) => byId.get(id))
    .filter((p): p is NonNullable<typeof p> => !!p)
    .map((p) => ({
      id: p.id,
      title: p.title,
      type: p.type,
      status: p.status,
      topics: p.topics.map((t) => t.topic.name),
      year: p.year.label,
      event: p.event ? { name: p.event.name, level: p.event.level } : null,
      resultKind: p.resultKind,
      resultText: p.resultText,
      productKind: p.productKind.name,
      masters: p.masters.map((m) => m.user.name),
      archived: !!p.archivedAt,
      students: p.students.map((s) => ({
        id: s.student.id,
        name: fullName(s.student),
        role: s.role,
        lyceumStatus: s.student.lyceumStatus,
        afterStatus: s.student.afterStatus,
        afterPlace: s.student.afterPlace,
      })),
    }));
}
export type ListCard = Awaited<ReturnType<typeof loadListCards>>[number];

/**
 * Полные данные проектов для карточки и выгрузок.
 * Контакты студентов вырезаются на сервере по правам пользователя.
 * includeContacts=false убирает контакты даже у тех, кто имеет право.
 */
export async function loadFullProjects(ids: string[], viewer: Viewer, opts: { includeContacts?: boolean } = {}) {
  const scope = await contactScope(viewer);
  const rows = await prisma.project.findMany({
    where: { id: { in: ids } },
    include: {
      topics: { include: { topic: true } },
      audiences: { include: { audience: true } },
      tags: { include: { tag: true } },
      year: true,
      event: true,
      industry: true,
      productKind: true,
      masters: { include: { user: { select: { id: true, name: true } } } },
      students: { include: { student: true } },
      files: true,
    },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids
    .map((id) => byId.get(id))
    .filter((p): p is NonNullable<typeof p> => !!p)
    .map((p) => {
      const isMaster = p.masters.some((m) => m.userId === viewer.id);
      return {
        id: p.id,
        title: p.title,
        summary: p.summary,
        type: p.type,
        status: p.status,
        isPublic: p.isPublic,
        links: p.links,
        archived: !!p.archivedAt,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        topics: p.topics.map((t) => ({ id: t.topic.id, name: t.topic.name })),
        audiences: p.audiences.map((a) => ({ id: a.audience.id, name: a.audience.name })),
        keywords: p.tags.filter((t) => t.tag.kind === "KEYWORD").map((t) => t.tag.name),
        technologies: p.tags.filter((t) => t.tag.kind === "TECH").map((t) => t.tag.name),
        year: { id: p.year.id, label: p.year.label, startYear: p.year.startYear },
        event: p.event ? { id: p.event.id, name: p.event.name, level: p.event.level, date: p.event.date, city: p.event.city } : null,
        industry: p.industry ? { id: p.industry.id, name: p.industry.name } : null,
        productKind: { id: p.productKind.id, name: p.productKind.name },
        resultKind: p.resultKind,
        resultText: p.resultText,
        masters: p.masters.map((m) => ({ id: m.user.id, name: m.user.name })),
        files: p.files.map((f) => ({ id: f.id, name: f.name, size: f.size, mime: f.mime })),
        canEdit: viewer.role === "ADMIN" || isMaster,
        students: p.students.map((s) => {
          const safe = stripContacts(s.student, opts.includeContacts === false ? new Set<string>() : scope);
          return {
            id: safe.id,
            name: fullName(safe),
            role: s.role,
            group: safe.group,
            gradYear: safe.gradYear,
            lyceumStatus: safe.lyceumStatus,
            afterStatus: safe.afterStatus,
            afterPlace: safe.afterPlace,
            phone: safe.phone,
            telegram: safe.telegram,
            email: safe.email,
            contactsVisible: safe.contactsVisible,
          };
        }),
      };
    });
}
export type FullProject = Awaited<ReturnType<typeof loadFullProjects>>[number];
