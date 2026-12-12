import { prisma } from "@/lib/db";
import { fullName } from "@/lib/labels";
import { invalidateVocabulary } from "@/lib/search";

/**
 * Пересобирает текст для поиска у проектов: название, описание, теги, тематики с синонимами,
 * аудитория, мероприятие, вид продукта, отрасль, ФИО студентов и мастеров.
 * Вызывается при сохранении проекта и при изменении справочников, студентов и тегов.
 */
export async function rebuildSearchText(projectIds?: string[]) {
  const projects = await prisma.project.findMany({
    where: projectIds ? { id: { in: projectIds } } : undefined,
    include: {
      topics: { include: { topic: true } },
      audiences: { include: { audience: true } },
      tags: { include: { tag: true } },
      masters: { include: { user: true } },
      students: { include: { student: true } },
      event: true,
      productKind: true,
      industry: true,
    },
  });
  for (const p of projects) {
    const parts = [
      p.title,
      p.summary,
      ...p.tags.map((t) => t.tag.name),
      ...p.topics.flatMap((t) => [t.topic.name, ...t.topic.synonyms]),
      ...p.audiences.map((a) => a.audience.name),
      p.event?.name ?? "",
      p.productKind.name,
      p.industry?.name ?? "",
      p.resultText ?? "",
      ...p.students.map((s) => fullName(s.student)),
      ...p.masters.map((m) => m.user.name),
    ];
    // «ё» заменяем на «е», чтобы «зеленый» и «зелёный» находили друг друга
    const searchText = parts.filter(Boolean).join(" \n ").replace(/ё/g, "е").replace(/Ё/g, "Е");
    if (searchText !== p.searchText) {
      await prisma.project.update({ where: { id: p.id }, data: { searchText }, select: { id: true } });
    }
  }
  invalidateVocabulary();
}

export async function projectIdsForStudent(studentId: string) {
  const rows = await prisma.projectStudent.findMany({ where: { studentId }, select: { projectId: true } });
  return rows.map((r) => r.projectId);
}
