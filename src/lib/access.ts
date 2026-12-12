import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export type Viewer = { id: string; name: string; email: string; role: "ADMIN" | "MASTER" };

/** Текущий пользователь. Роль и блокировка всегда читаются из базы, а не из cookie. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const session = await auth();
  const id = (session?.user as { id?: string } | undefined)?.id;
  if (!id) return null;
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.blocked) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role };
});

export async function requireViewer(): Promise<Viewer> {
  const v = await getViewer();
  if (!v) redirect("/login");
  return v;
}

export async function requireAdmin(): Promise<Viewer> {
  const v = await requireViewer();
  if (v.role !== "ADMIN") redirect("/");
  return v;
}

export const isAdmin = (v: Viewer | null) => v?.role === "ADMIN";

/** «Свои» студенты мастера: те, кто есть в его проектах, и те, кого он завёл сам. */
export const ownStudentIds = cache(async (viewerId: string): Promise<Set<string>> => {
  const rows = await prisma.student.findMany({
    where: {
      OR: [
        { createdById: viewerId },
        { projects: { some: { project: { masters: { some: { userId: viewerId } } } } } },
      ],
    },
    select: { id: true },
  });
  return new Set(rows.map((r) => r.id));
});

/** Набор студентов, чьи контакты этот пользователь имеет право видеть. null значит «все». */
export async function contactScope(v: Viewer): Promise<Set<string> | null> {
  if (v.role === "ADMIN") return null;
  return ownStudentIds(v.id);
}

export function canSeeContacts(scope: Set<string> | null, studentId: string) {
  return scope === null || scope.has(studentId);
}

export async function canEditProject(v: Viewer, projectId: string) {
  if (v.role === "ADMIN") return true;
  const m = await prisma.projectMaster.findUnique({ where: { projectId_userId: { projectId, userId: v.id } } });
  return !!m;
}

export async function canEditStudent(v: Viewer, studentId: string) {
  if (v.role === "ADMIN") return true;
  return (await ownStudentIds(v.id)).has(studentId);
}

type WithContacts = { id: string; phone?: string | null; telegram?: string | null; email?: string | null };

/**
 * Убирает контакты студента на сервере, если смотреть их нельзя.
 * Все данные о студентах, которые уходят в браузер или в выгрузку, проходят через эту функцию.
 */
export function stripContacts<T extends WithContacts>(s: T, scope: Set<string> | null) {
  const allowed = canSeeContacts(scope, s.id);
  const { phone, telegram, email, ...rest } = s;
  return allowed
    ? { ...rest, phone: phone ?? null, telegram: telegram ?? null, email: email ?? null, contactsVisible: true as const }
    : { ...rest, phone: null, telegram: null, email: null, contactsVisible: false as const };
}
