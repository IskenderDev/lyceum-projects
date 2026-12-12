"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/access";
import { rebuildSearchText } from "@/lib/searchText";
import type { EventLevel, Role } from "@/generated/prisma/enums";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const back = (path: string, msg: string) => redirect(`${path}${path.includes("?") ? "&" : "?"}msg=${encodeURIComponent(msg)}`);
async function audit(entity: string, entityId: string, field: string, oldValue: string | null, newValue: string | null, userId: string) {
  await prisma.auditLog.create({ data: { entity, entityId, field, oldValue, newValue, userId } });
}

/* ---------------- Пользователи ---------------- */

export async function createInvite(f: FormData) {
  const v = await requireAdmin();
  const email = str(f, "email").toLowerCase();
  const name = str(f, "name");
  const role = (str(f, "role") === "ADMIN" ? "ADMIN" : "MASTER") as Role;
  if (!/^\S+@\S+\.\S+$/.test(email) || !name) back("/admin/users", "Укажите имя и правильную почту.");
  if (await prisma.user.findUnique({ where: { email } })) back("/admin/users", "Пользователь с такой почтой уже есть.");
  const token = crypto.randomBytes(24).toString("base64url");
  await prisma.invite.create({ data: { token, email, name, role, expiresAt: new Date(Date.now() + 14 * 86400000), createdById: v.id } });
  await audit("user", email, "приглашение", null, role, v.id);
  revalidatePath("/admin/users");
  redirect(`/admin/users?invite=${token}`);
}

export async function setUserRole(f: FormData) {
  const v = await requireAdmin();
  const id = str(f, "id");
  const role = (str(f, "role") === "ADMIN" ? "ADMIN" : "MASTER") as Role;
  if (id === v.id) back("/admin/users", "Свою роль поменять нельзя: можно остаться без администратора.");
  const u = await prisma.user.update({ where: { id }, data: { role } });
  await audit("user", id, "роль", null, role, v.id);
  revalidatePath("/admin/users");
  back("/admin/users", `Роль пользователя «${u.name}» изменена.`);
}

export async function setUserBlocked(f: FormData) {
  const v = await requireAdmin();
  const id = str(f, "id");
  const blocked = str(f, "blocked") === "1";
  if (id === v.id) back("/admin/users", "Себя заблокировать нельзя.");
  const u = await prisma.user.update({ where: { id }, data: { blocked } });
  await audit("user", id, "блокировка", null, blocked ? "заблокирован" : "разблокирован", v.id);
  revalidatePath("/admin/users");
  back("/admin/users", blocked ? `«${u.name}» заблокирован(а) и больше не сможет войти.` : `«${u.name}» снова может входить.`);
}

export async function revokeInvite(f: FormData) {
  await requireAdmin();
  await prisma.invite.delete({ where: { id: str(f, "id") } }).catch(() => null);
  revalidatePath("/admin/users");
}

/* ---------------- Справочники ---------------- */

type Simple = "audience" | "productKind" | "industry";
const simpleModel = (k: Simple) =>
  ({ audience: prisma.audience, productKind: prisma.productKind, industry: prisma.industry })[k] as unknown as {
    create: (a: { data: { name: string; hint?: string | null } }) => Promise<unknown>;
    update: (a: { where: { id: string }; data: { name: string; hint?: string | null } }) => Promise<unknown>;
  };

const SIMPLE_KINDS: Simple[] = ["audience", "productKind", "industry"];
const D = "/admin/dictionaries";

async function allProjectIdsUsing(where: object) {
  return (await prisma.project.findMany({ where, select: { id: true } })).map((p) => p.id);
}

export async function saveSimple(f: FormData) {
  const v = await requireAdmin();
  const kind = str(f, "kind") as Simple;
  if (!SIMPLE_KINDS.includes(kind)) return;
  const id = str(f, "id");
  const name = str(f, "name");
  const hint = kind === "industry" ? str(f, "hint") || null : undefined;
  if (!name) back(D, "Название не может быть пустым.");
  try {
    if (id) await simpleModel(kind).update({ where: { id }, data: { name, ...(hint !== undefined ? { hint } : {}) } });
    else await simpleModel(kind).create({ data: { name, ...(hint !== undefined ? { hint } : {}) } });
  } catch {
    back(D, `«${name}» уже есть в справочнике.`);
  }
  await audit("dictionary", kind, id ? "изменение" : "добавление", null, name, v.id);
  const field = kind === "audience" ? { audiences: { some: { audienceId: id } } } : kind === "productKind" ? { productKindId: id } : { industryId: id };
  if (id) await rebuildSearchText(await allProjectIdsUsing(field));
  revalidatePath(D);
  back(D, "Сохранено.");
}

export async function saveTopic(f: FormData) {
  const v = await requireAdmin();
  const id = str(f, "id");
  const name = str(f, "name");
  const synonyms = str(f, "synonyms").split(",").map((s) => s.trim()).filter(Boolean);
  if (!name) back(D, "Название тематики не может быть пустым.");
  try {
    if (id) await prisma.topic.update({ where: { id }, data: { name, synonyms } });
    else await prisma.topic.create({ data: { name, synonyms, sort: 100 } });
  } catch {
    back(D, `Тематика «${name}» уже есть.`);
  }
  await audit("topic", id || name, id ? "изменение" : "добавление", null, `${name}: ${synonyms.join(", ")}`, v.id);
  if (id) await rebuildSearchText(await allProjectIdsUsing({ topics: { some: { topicId: id } } }));
  revalidatePath(D);
  back(D, "Тематика сохранена.");
}

export async function mergeTopics(f: FormData) {
  const v = await requireAdmin();
  const from = str(f, "from");
  const into = str(f, "into");
  if (!from || !into || from === into) back(D, "Выберите две разные тематики.");
  const [a, b] = await Promise.all([prisma.topic.findUnique({ where: { id: from } }), prisma.topic.findUnique({ where: { id: into } })]);
  if (!a || !b) back(D, "Тематика не найдена.");
  const ids = await allProjectIdsUsing({ topics: { some: { topicId: from } } });
  await prisma.$transaction(async (tx) => {
    for (const pid of ids) {
      await tx.projectTopic.upsert({ where: { projectId_topicId: { projectId: pid, topicId: into } }, create: { projectId: pid, topicId: into }, update: {} });
    }
    await tx.projectTopic.deleteMany({ where: { topicId: from } });
    // Старое название становится синонимом, чтобы поиск по нему продолжал работать.
    await tx.topic.update({ where: { id: into }, data: { synonyms: [...new Set([...b!.synonyms, a!.name, ...a!.synonyms])] } });
    await tx.topic.delete({ where: { id: from } });
  });
  await audit("topic", into, "объединение", a!.name, b!.name, v.id);
  await rebuildSearchText(ids);
  revalidatePath(D);
  back(D, `Тематика «${a!.name}» объединена с «${b!.name}». Проектов перенесено: ${ids.length}.`);
}

export async function mergeTags(f: FormData) {
  const v = await requireAdmin();
  const ids = f.getAll("tagIds").map(String).filter(Boolean);
  const finalName = str(f, "name");
  if (ids.length < 2) back(D, "Отметьте хотя бы два тега, которые нужно объединить.");
  const tags = await prisma.tag.findMany({ where: { id: { in: ids } } });
  const kind = tags[0]?.kind;
  if (!kind || tags.some((t) => t.kind !== kind)) back(D, "Объединять можно только теги одного вида: ключевые слова с ключевыми словами, технологии с технологиями.");
  const name = finalName || tags[0].name;
  let target = tags.find((t) => t.name.toLowerCase() === name.toLowerCase()) ?? tags[0];
  const sources = tags.filter((t) => t.id !== target.id);
  const projectIds = await allProjectIdsUsing({ tags: { some: { tagId: { in: ids } } } });
  await prisma.$transaction(async (tx) => {
    for (const s of sources) {
      const links = await tx.projectTag.findMany({ where: { tagId: s.id } });
      for (const l of links)
        await tx.projectTag.upsert({ where: { projectId_tagId: { projectId: l.projectId, tagId: target.id } }, create: { projectId: l.projectId, tagId: target.id }, update: {} });
      await tx.projectTag.deleteMany({ where: { tagId: s.id } });
      await tx.tag.delete({ where: { id: s.id } });
    }
    if (target.name !== name) {
      // Если тег с таким названием уже есть (не среди выбранных), переносим и туда.
      const clash = await tx.tag.findFirst({ where: { kind, name: { equals: name, mode: "insensitive" }, id: { not: target.id } } });
      if (clash) {
        const links = await tx.projectTag.findMany({ where: { tagId: target.id } });
        for (const l of links)
          await tx.projectTag.upsert({ where: { projectId_tagId: { projectId: l.projectId, tagId: clash.id } }, create: { projectId: l.projectId, tagId: clash.id }, update: {} });
        await tx.tag.delete({ where: { id: target.id } });
        target = clash;
      } else target = await tx.tag.update({ where: { id: target.id }, data: { name } });
    }
  });
  await audit("tag", target.id, "объединение", tags.map((t) => t.name).join(", "), target.name, v.id);
  await rebuildSearchText(projectIds);
  revalidatePath(D);
  back(D, `Теги ${tags.map((t) => `«${t.name}»`).join(", ")} объединены в «${target.name}». Проектов с этим тегом: ${projectIds.length}.`);
}

export async function renameTag(f: FormData) {
  const v = await requireAdmin();
  const id = str(f, "id");
  const name = str(f, "name");
  if (!name) back(D, "Название тега не может быть пустым.");
  const old = await prisma.tag.findUnique({ where: { id } });
  try {
    await prisma.tag.update({ where: { id }, data: { name } });
  } catch {
    back(D, `Тег «${name}» уже есть. Чтобы соединить их, используйте объединение.`);
  }
  await audit("tag", id, "переименование", old?.name ?? null, name, v.id);
  await rebuildSearchText(await allProjectIdsUsing({ tags: { some: { tagId: id } } }));
  revalidatePath(D);
  back(D, "Тег переименован.");
}

export async function deleteUnusedTag(f: FormData) {
  await requireAdmin();
  const id = str(f, "id");
  const used = await prisma.projectTag.count({ where: { tagId: id } });
  if (used) back(D, "Тег используется в проектах, удалить нельзя. Его можно объединить с другим.");
  await prisma.tag.delete({ where: { id } });
  revalidatePath(D);
}

export async function saveEvent(f: FormData) {
  const v = await requireAdmin();
  const id = str(f, "id");
  const name = str(f, "name");
  if (!name) back(D, "Укажите название мероприятия.");
  const dateStr = str(f, "date");
  const level = (["LYCEUM", "CITY", "NATIONAL", "INTERNATIONAL"].includes(str(f, "level")) ? str(f, "level") : "CITY") as EventLevel;
  const url = str(f, "url");
  if (url && !/^https?:\/\//i.test(url)) back(D, "Ссылка на мероприятие должна начинаться с http:// или https://");
  const data = { name, organizer: str(f, "organizer") || null, city: str(f, "city") || null, level, url: url || null, date: dateStr ? new Date(dateStr) : null };
  try {
    if (id) await prisma.event.update({ where: { id }, data });
    else await prisma.event.create({ data });
  } catch {
    back(D, `Мероприятие «${name}» уже есть.`);
  }
  await audit("event", id || name, id ? "изменение" : "добавление", null, name, v.id);
  if (id) await rebuildSearchText(await allProjectIdsUsing({ eventId: id }));
  revalidatePath(D);
  back(D, "Мероприятие сохранено.");
}

export async function addYear(f: FormData) {
  const v = await requireAdmin();
  const start = Number(str(f, "startYear"));
  if (!Number.isInteger(start) || start < 2000 || start > 2100) back(D, "Укажите год начала, например 2027.");
  try {
    await prisma.academicYear.create({ data: { startYear: start, label: `${start}–${start + 1}` } });
  } catch {
    back(D, "Такой учебный год уже есть.");
  }
  await audit("dictionary", "year", "добавление", null, String(start), v.id);
  revalidatePath(D);
  back(D, "Учебный год добавлен.");
}
