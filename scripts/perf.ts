/**
 * Проверка скорости поиска на 2000 проектах.
 * Запускать только на отдельной базе: PERF_DATABASE_URL=... npx tsx scripts/perf.ts
 * Копирует проекты из сида, пока их не станет 2000, и замеряет поиск с фильтрами.
 */
import "dotenv/config";
if (process.env.PERF_DATABASE_URL) process.env.DATABASE_URL = process.env.PERF_DATABASE_URL;
else throw new Error("Укажите PERF_DATABASE_URL — отдельную базу, её данные будут дополнены копиями");

(async () => {
  const { prisma } = await import("@/lib/db");
  const { runSearch, parseSearchParams } = await import("@/lib/search");
  const { rebuildSearchText } = await import("@/lib/searchText");
  const base = await prisma.project.findMany({ include: { topics: true, audiences: true, tags: true, masters: true } });
  let count = await prisma.project.count();
  const words = ["мобильное", "приложение", "сайт", "бот", "система", "платформа", "сервис", "игра", "карта", "учёт"];
  let i = 0;
  while (count < 2000) {
    const src = base[i % base.length];
    const { id: _id, createdAt: _c, updatedAt: _u, topics, audiences, tags, masters, searchText: _s, ...rest } = src as any;
    await prisma.project.create({
      data: {
        ...rest,
        title: `${src.title} — вариант ${i + 1}`,
        summary: `${src.summary} ${words[i % words.length]} ${i}`,
        topics: { create: topics.map((t: any) => ({ topicId: t.topicId })) },
        audiences: { create: audiences.map((a: any) => ({ audienceId: a.audienceId })) },
        tags: { create: tags.map((t: any) => ({ tagId: t.tagId })) },
        masters: { create: masters.map((m: any) => ({ userId: m.userId })) },
      },
    });
    i++;
    count++;
  }
  await rebuildSearchText();
  console.log("Проектов в базе:", await prisma.project.count());
  const queries: Record<string, string>[] = [
    { q: "корм" }, { q: "экалогия" }, { q: "инклюзия" }, { q: "коровы" }, {},
    { q: "приложение", sort: "year" }, { topic: base[0] ? "" : "" },
  ];
  const topic = await prisma.topic.findFirst({ where: { name: "Экология и охрана природы" } });
  queries.push({ topic: topic!.id, type: "HACKATHON", yfrom: "2025", yto: "2025" });
  for (const raw of queries) {
    await runSearch(parseSearchParams(raw)); // прогрев
    const t0 = performance.now();
    const r = await runSearch(parseSearchParams(raw));
    console.log(JSON.stringify(raw), `найдено ${r.total}`, `${Math.round(performance.now() - t0)} мс`);
  }
  await prisma.$disconnect();
})();
