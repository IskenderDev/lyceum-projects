"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireViewer, canEditProject } from "@/lib/access";
import { logChanges } from "@/lib/audit";
import { rebuildSearchText } from "@/lib/searchText";
import type { ProjectType, ProjectStatus, ResultKind, StudentRole, LyceumStatus, AfterStatus } from "@/generated/prisma/enums";
import { fullName } from "@/lib/labels";

export type NewStudent = {
  lastName: string;
  firstName: string;
  middleName?: string;
  group: string;
  gradYear: number | string;
  lyceumStatus: LyceumStatus;
  afterStatus: AfterStatus;
  afterPlace?: string;
  phone?: string;
  telegram?: string;
  email?: string;
  consent: boolean;
  consentByParent: boolean;
};

export type FormStudent = { studentId?: string; label?: string; role: StudentRole; new?: NewStudent };

export type ProjectFormData = {
  title: string;
  summary: string;
  type: ProjectType | "";
  productKindId: string;
  industryId: string;
  eventId: string;
  resultKind: ResultKind | "";
  resultText: string;
  yearId: string;
  status: ProjectStatus | "";
  isPublic: boolean;
  links: string[];
  topicIds: string[];
  audienceIds: string[];
  keywords: string[];
  technologies: string[];
  masterIds: string[];
  students: FormStudent[];
};

export type SaveResult = { ok: true; id: string } | { ok: false; errors: Record<string, string> };

function validate(d: ProjectFormData): Record<string, string> {
  const e: Record<string, string> = {};
  if (!d.title.trim()) e.title = "Напишите название проекта.";
  if (!d.summary.trim()) e.summary = "Коротко опишите, какую проблему решает проект и как.";
  else if (d.summary.length > 1000) e.summary = `Описание длиннее 1000 знаков (сейчас ${d.summary.length}). Сократите его.`;
  if (!d.type) e.type = "Выберите тип проекта.";
  if (!d.productKindId) e.productKindId = "Выберите вид продукта.";
  if (!d.yearId) e.yearId = "Выберите учебный год.";
  if (!d.status) e.status = "Выберите статус проекта.";
  if ((d.type === "HACKATHON" || d.type === "CONTEST") && !d.eventId)
    e.eventId = "Для хакатона и конкурса выберите мероприятие из списка. Если его нет, попросите администратора добавить.";
  for (const [i, l] of d.links.entries()) {
    if (l.trim() && !/^https?:\/\/\S+$/i.test(l.trim())) e[`links.${i}`] = "Ссылка должна начинаться с http:// или https://";
  }
  if (!d.topicIds.length) e.topicIds = "Выберите хотя бы одну тематику.";
  if (!d.audienceIds.length) e.audienceIds = "Выберите, для кого проект (хотя бы один вариант).";
  if (!d.masterIds.length) e.masterIds = "У проекта должен быть хотя бы один мастер.";
  d.students.forEach((s, i) => {
    if (s.studentId) return;
    const n = s.new;
    if (!n) {
      e[`students.${i}`] = "Выберите студента из списка или заполните данные нового.";
      return;
    }
    if (!n.lastName?.trim()) e[`students.${i}.lastName`] = "Укажите фамилию.";
    if (!n.firstName?.trim()) e[`students.${i}.firstName`] = "Укажите имя.";
    if (!n.group?.trim()) e[`students.${i}.group`] = "Укажите группу.";
    const y = Number(n.gradYear);
    if (!Number.isInteger(y) || y < 2000 || y > 2100) e[`students.${i}.gradYear`] = "Укажите год выпуска, например 2027.";
    if (!n.consent) e[`students.${i}.consent`] = "Без согласия на обработку данных студента добавить нельзя.";
    if (n.email && !/^\S+@\S+\.\S+$/.test(n.email)) e[`students.${i}.email`] = "Проверьте адрес почты.";
  });
  return e;
}

const norm = (s?: string) => (s ?? "").trim().replace(/\s+/g, " ");

async function upsertTags(names: string[], kind: "KEYWORD" | "TECH") {
  const ids: string[] = [];
  for (const raw of names) {
    const name = norm(raw);
    if (!name) continue;
    const existing = await prisma.tag.findFirst({ where: { kind, name: { equals: name, mode: "insensitive" } } });
    ids.push(existing ? existing.id : (await prisma.tag.create({ data: { kind, name } })).id);
  }
  return [...new Set(ids)];
}

export async function saveProject(projectId: string | null, d: ProjectFormData): Promise<SaveResult> {
  const v = await requireViewer();
  if (projectId && !(await canEditProject(v, projectId))) return { ok: false, errors: { form: "У вас нет прав изменять этот проект." } };
  // Мастер всегда остаётся в списке мастеров своего нового проекта
  if (!projectId && v.role !== "ADMIN" && !d.masterIds.includes(v.id)) d.masterIds = [v.id, ...d.masterIds];
  const errors = validate(d);
  if (Object.keys(errors).length) return { ok: false, errors };

  // Студенты: выбранные из базы + новые. Если новый совпадает с существующим по ФИО и году выпуска — берём существующего (защита от дублей).
  const studentLinks: { studentId: string; role: StudentRole }[] = [];
  for (const s of d.students) {
    if (s.studentId) {
      studentLinks.push({ studentId: s.studentId, role: s.role });
      continue;
    }
    const n = s.new!;
    const dup = await prisma.student.findFirst({
      where: {
        lastName: { equals: norm(n.lastName), mode: "insensitive" },
        firstName: { equals: norm(n.firstName), mode: "insensitive" },
        gradYear: Number(n.gradYear),
      },
    });
    if (dup) {
      studentLinks.push({ studentId: dup.id, role: s.role });
      continue;
    }
    const created = await prisma.student.create({
      data: {
        lastName: norm(n.lastName), firstName: norm(n.firstName), middleName: norm(n.middleName) || null,
        group: norm(n.group), gradYear: Number(n.gradYear), lyceumStatus: n.lyceumStatus, afterStatus: n.afterStatus,
        afterPlace: norm(n.afterPlace) || null, phone: norm(n.phone) || null, telegram: norm(n.telegram) || null, email: norm(n.email) || null,
        consent: true, consentDate: new Date(), consentByParent: !!n.consentByParent, createdById: v.id,
      },
    });
    await logChanges("student", created.id, null, {}, v.id);
    studentLinks.push({ studentId: created.id, role: s.role });
  }
  const uniqueStudents = [...new Map(studentLinks.map((s) => [s.studentId, s])).values()];

  const tagIds = [...(await upsertTags(d.keywords, "KEYWORD")), ...(await upsertTags(d.technologies, "TECH"))];
  const data = {
    title: norm(d.title),
    summary: d.summary.trim(),
    type: d.type as ProjectType,
    productKindId: d.productKindId,
    industryId: d.industryId || null,
    eventId: d.eventId || null,
    resultKind: (d.resultKind || null) as ResultKind | null,
    resultText: norm(d.resultText) || null,
    yearId: d.yearId,
    status: d.status as ProjectStatus,
    isPublic: !!d.isPublic,
    links: d.links.map((l) => l.trim()).filter(Boolean),
  };

  const snapshot = async (id: string) => {
    const p = await prisma.project.findUniqueOrThrow({
      where: { id },
      include: {
        topics: { include: { topic: true } }, audiences: { include: { audience: true } }, tags: { include: { tag: true } },
        masters: { include: { user: true } }, students: { include: { student: true } }, event: true, year: true, productKind: true, industry: true,
      },
    });
    return {
      title: p.title, summary: p.summary, type: p.type, status: p.status, resultKind: p.resultKind, resultText: p.resultText,
      isPublic: p.isPublic ? "да" : "нет", links: p.links, event: p.event?.name, year: p.year.label, productKind: p.productKind.name, industry: p.industry?.name,
      topics: p.topics.map((t) => t.topic.name).sort(), audiences: p.audiences.map((a) => a.audience.name).sort(),
      keywords: p.tags.filter((t) => t.tag.kind === "KEYWORD").map((t) => t.tag.name).sort(),
      technologies: p.tags.filter((t) => t.tag.kind === "TECH").map((t) => t.tag.name).sort(),
      masters: p.masters.map((m) => m.user.name).sort(),
      students: p.students.map((s) => fullName(s.student)).sort(),
    };
  };

  let id = projectId;
  const before = id ? await snapshot(id) : null;
  if (id) {
    await prisma.$transaction([
      prisma.projectTopic.deleteMany({ where: { projectId: id } }),
      prisma.projectAudience.deleteMany({ where: { projectId: id } }),
      prisma.projectTag.deleteMany({ where: { projectId: id } }),
      prisma.projectMaster.deleteMany({ where: { projectId: id } }),
      prisma.projectStudent.deleteMany({ where: { projectId: id } }),
      prisma.project.update({
        where: { id },
        data: {
          ...data,
          topics: { create: d.topicIds.map((topicId) => ({ topicId })) },
          audiences: { create: d.audienceIds.map((audienceId) => ({ audienceId })) },
          tags: { create: tagIds.map((tagId) => ({ tagId })) },
          masters: { create: [...new Set(d.masterIds)].map((userId) => ({ userId })) },
          students: { create: uniqueStudents },
        },
      }),
    ]);
  } else {
    const created = await prisma.project.create({
      data: {
        ...data,
        createdById: v.id,
        topics: { create: d.topicIds.map((topicId) => ({ topicId })) },
        audiences: { create: d.audienceIds.map((audienceId) => ({ audienceId })) },
        tags: { create: tagIds.map((tagId) => ({ tagId })) },
        masters: { create: [...new Set(d.masterIds)].map((userId) => ({ userId })) },
        students: { create: uniqueStudents },
      },
    });
    id = created.id;
  }
  await logChanges("project", id, before, await snapshot(id), v.id);
  await rebuildSearchText([id]);
  await prisma.projectDraft.deleteMany({ where: { userId: v.id, projectId: projectId ?? null } });
  revalidatePath("/");
  revalidatePath(`/projects/${id}`);
  return { ok: true, id };
}

export async function saveDraft(projectId: string | null, data: ProjectFormData) {
  const v = await requireViewer();
  const existing = await prisma.projectDraft.findFirst({ where: { userId: v.id, projectId } });
  const json = JSON.parse(JSON.stringify(data));
  if (existing) await prisma.projectDraft.update({ where: { id: existing.id }, data: { data: json } });
  else await prisma.projectDraft.create({ data: { userId: v.id, projectId, data: json } });
  return { savedAt: new Date().toISOString() };
}

export async function discardDraft(projectId: string | null) {
  const v = await requireViewer();
  await prisma.projectDraft.deleteMany({ where: { userId: v.id, projectId } });
}
