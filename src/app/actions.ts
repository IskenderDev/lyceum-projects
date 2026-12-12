"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireViewer } from "@/lib/access";

export async function saveSelection(name: string, query: string) {
  const v = await requireViewer();
  const clean = name.trim().slice(0, 200);
  if (!clean) return { error: "Введите название подборки" };
  const s = await prisma.savedSelection.create({ data: { name: clean, query: query.replace(/^\?/, ""), createdById: v.id } });
  revalidatePath("/");
  revalidatePath("/selections");
  return { id: s.id };
}

export async function deleteSelection(id: string) {
  const v = await requireViewer();
  const s = await prisma.savedSelection.findUnique({ where: { id } });
  if (!s) return;
  if (v.role !== "ADMIN" && s.createdById !== v.id) return;
  await prisma.savedSelection.delete({ where: { id } });
  revalidatePath("/selections");
  revalidatePath("/");
}
