import { prisma } from "@/lib/db";

export async function loadDictionaries() {
  const [topics, audiences, kinds, industries, years, events, masters] = await Promise.all([
    prisma.topic.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }] }),
    prisma.audience.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }] }),
    prisma.productKind.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }] }),
    prisma.industry.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }] }),
    prisma.academicYear.findMany({ orderBy: { startYear: "asc" } }),
    prisma.event.findMany({ orderBy: [{ date: "desc" }, { name: "asc" }] }),
    prisma.user.findMany({ where: { blocked: false }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return {
    topics: topics.map((t) => ({ id: t.id, name: t.name, synonyms: t.synonyms })),
    audiences: audiences.map((a) => ({ id: a.id, name: a.name })),
    kinds: kinds.map((k) => ({ id: k.id, name: k.name })),
    industries: industries.map((i) => ({ id: i.id, name: i.name, hint: i.hint })),
    years: years.map((y) => ({ id: y.id, label: y.label, startYear: y.startYear })),
    events: events.map((e) => ({ id: e.id, name: e.name, level: e.level, date: e.date?.toISOString() ?? null })),
    masters,
  };
}
export type Dictionaries = Awaited<ReturnType<typeof loadDictionaries>>;

/** Заголовок подборки по фильтрам, например «Проекты студентов: Инклюзия, 2024–2026». */
export function selectionTitle(
  d: Dictionaries,
  p: { topic: string[]; yfrom?: number; yto?: number; q?: string },
) {
  const parts: string[] = [];
  const names = p.topic.map((id) => d.topics.find((t) => t.id === id)?.name).filter(Boolean) as string[];
  if (names.length) parts.push(names.join(", "));
  else if (p.q) parts.push(`«${p.q}»`);
  if (p.yfrom || p.yto) {
    const from = p.yfrom ?? d.years[0]?.startYear;
    const to = (p.yto ?? d.years[d.years.length - 1]?.startYear ?? from ?? 0) + 1;
    parts.push(from === to - 1 ? `${from}–${to}` : `${from}–${to}`);
  }
  return parts.length ? `Проекты студентов: ${parts.join(", ")}` : "Проекты студентов";
}
