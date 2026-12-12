"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireViewer, canEditProject } from "@/lib/access";
import { logChanges } from "@/lib/audit";
import { deleteStored } from "@/lib/storage";

export async function archiveProject(id: string, archived: boolean) {
  const v = await requireViewer();
  if (!(await canEditProject(v, id))) throw new Error("Нет прав на изменение этого проекта");
  const before = await prisma.project.findUniqueOrThrow({ where: { id } });
  await prisma.project.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } });
  await logChanges("project", id, { archived: before.archivedAt ? "да" : "нет" }, { archived: archived ? "да" : "нет" }, v.id);
  revalidatePath(`/projects/${id}`);
  revalidatePath("/");
}

/** Полное удаление — только администратор. */
export async function deleteProject(id: string) {
  const v = await requireViewer();
  if (v.role !== "ADMIN") throw new Error("Полностью удалить проект может только администратор");
  const files = await prisma.projectFile.findMany({ where: { projectId: id } });
  for (const f of files) await deleteStored(f.key).catch(() => {});
  await prisma.project.delete({ where: { id } });
  await logChanges("project", id, { удаление: "" }, { удаление: "проект удалён" }, v.id);
  revalidatePath("/");
  redirect("/?archive=1");
}

export async function deleteFile(fileId: string) {
  const v = await requireViewer();
  const f = await prisma.projectFile.findUniqueOrThrow({ where: { id: fileId } });
  if (!(await canEditProject(v, f.projectId))) throw new Error("Нет прав");
  await deleteStored(f.key).catch(() => {});
  await prisma.projectFile.delete({ where: { id: fileId } });
  await logChanges("project", f.projectId, { files: f.name }, { files: "" }, v.id);
  revalidatePath(`/projects/${f.projectId}`);
}
