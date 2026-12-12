import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/access";
import { eventLevelLabel } from "@/lib/labels";
import AdminNav from "@/components/AdminNav";
import { saveSimple, saveTopic, mergeTopics, mergeTags, renameTag, deleteUnusedTag, saveEvent, addYear } from "../actions";

export const dynamic = "force-dynamic";

function SimpleList({ title, kind, items }: { title: string; kind: string; items: { id: string; name: string; hint?: string | null; n: number }[] }) {
  return (
    <details className="card">
      <summary className="cursor-pointer font-semibold">{title} ({items.length})</summary>
      <ul className="mt-3 space-y-2">
        {items.map((i) => (
          <li key={i.id}>
            <form action={saveSimple} className="flex flex-wrap gap-2">
              <input type="hidden" name="kind" value={kind} />
              <input type="hidden" name="id" value={i.id} />
              <input name="name" defaultValue={i.name} className="input max-w-xs" />
              {kind === "industry" && <input name="hint" defaultValue={i.hint ?? ""} className="input max-w-xs" placeholder="Подсказка простыми словами" />}
              <button className="btn">Сохранить</button>
              <span className="self-center text-sm text-slate-500">в проектах: {i.n}</span>
            </form>
          </li>
        ))}
      </ul>
      <form action={saveSimple} className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
        <input type="hidden" name="kind" value={kind} />
        <input name="name" className="input max-w-xs" placeholder="Новое значение" />
        {kind === "industry" && <input name="hint" className="input max-w-xs" placeholder="Подсказка" />}
        <button className="btn-primary">Добавить</button>
      </form>
    </details>
  );
}

export default async function DictionariesPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const [topics, audiences, kinds, industries, events, years, tags] = await Promise.all([
    prisma.topic.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }], include: { _count: { select: { projects: true } } } }),
    prisma.audience.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }], include: { _count: { select: { projects: true } } } }),
    prisma.productKind.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }], include: { _count: { select: { projects: true } } } }),
    prisma.industry.findMany({ orderBy: [{ sort: "asc" }, { name: "asc" }], include: { _count: { select: { projects: true } } } }),
    prisma.event.findMany({ orderBy: [{ date: "desc" }], include: { _count: { select: { projects: true } } } }),
    prisma.academicYear.findMany({ orderBy: { startYear: "desc" }, include: { _count: { select: { projects: true } } } }),
    prisma.tag.findMany({ orderBy: [{ kind: "asc" }, { name: "asc" }], include: { _count: { select: { projects: true } } } }),
  ]);
  const tagGroups = [
    { kind: "KEYWORD", title: "Ключевые слова", items: tags.filter((t) => t.kind === "KEYWORD") },
    { kind: "TECH", title: "Технологии", items: tags.filter((t) => t.kind === "TECH") },
  ];
  return (
    <div className="space-y-4">
      <AdminNav active="/admin/dictionaries" msg={sp.msg} />

      {tagGroups.map((g) => (
        <details key={g.kind} className="card" open={g.kind === "KEYWORD"}>
          <summary className="cursor-pointer font-semibold">Теги: {g.title} ({g.items.length})</summary>
          <p className="muted mt-2">Если один и тот же смысл записан по-разному (например «коровы» и «КРС»), отметьте эти теги и объедините. Все проекты получат один общий тег.</p>
          <form action={mergeTags} className="mt-3 space-y-3" data-testid={`merge-form-${g.kind}`}>
            <div className="flex flex-wrap gap-2">
              {g.items.map((t) => (
                <label key={t.id} className="chip cursor-pointer">
                  <input type="checkbox" name="tagIds" value={t.id} data-testid={`tag-check-${t.name}`} /> {t.name} <span className="text-slate-500">({t._count.projects})</span>
                </label>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <input name="name" className="input max-w-xs" placeholder="Название после объединения" data-testid={`merge-name-${g.kind}`} />
              <button className="btn-primary" data-testid={`merge-tags-${g.kind}`}>Объединить отмеченные</button>
            </div>
          </form>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm text-brand-700">Переименовать или удалить тег</summary>
            <ul className="mt-2 space-y-1">
              {g.items.map((t) => (
                <li key={t.id} className="flex flex-wrap gap-2">
                  <form action={renameTag} className="flex gap-2">
                    <input type="hidden" name="id" value={t.id} />
                    <input name="name" defaultValue={t.name} className="input max-w-xs py-1" />
                    <button className="btn py-1">Переименовать</button>
                  </form>
                  {t._count.projects === 0 && (
                    <form action={deleteUnusedTag}><input type="hidden" name="id" value={t.id} /><button className="btn-danger py-1">Удалить</button></form>
                  )}
                </li>
              ))}
            </ul>
          </details>
        </details>
      ))}

      <details className="card">
        <summary className="cursor-pointer font-semibold">Тематики ({topics.length})</summary>
        <p className="muted mt-2">Синонимы через запятую. Поиск по синониму находит проекты этой тематики.</p>
        <ul className="mt-3 space-y-2">
          {topics.map((t) => (
            <li key={t.id}>
              <form action={saveTopic} className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto_auto]">
                <input type="hidden" name="id" value={t.id} />
                <input name="name" defaultValue={t.name} className="input" />
                <input name="synonyms" defaultValue={t.synonyms.join(", ")} className="input" />
                <button className="btn">Сохранить</button>
                <span className="self-center text-sm text-slate-500">в проектах: {t._count.projects}</span>
              </form>
            </li>
          ))}
        </ul>
        <form action={saveTopic} className="mt-3 grid gap-2 border-t border-slate-100 pt-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
          <input name="name" className="input" placeholder="Новая тематика" />
          <input name="synonyms" className="input" placeholder="Синонимы через запятую" />
          <button className="btn-primary">Добавить</button>
        </form>
        <form action={mergeTopics} className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-sm">
          Перенести все проекты из тематики
          <select name="from" className="input w-auto">{topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          в тематику
          <select name="into" className="input w-auto">{topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          <button className="btn-primary">Объединить</button>
          <span className="muted">Первая тематика удалится, её название станет синонимом второй.</span>
        </form>
      </details>

      <SimpleList title="Для кого (аудитории)" kind="audience" items={audiences.map((a) => ({ id: a.id, name: a.name, n: a._count.projects }))} />
      <SimpleList title="Виды продукта" kind="productKind" items={kinds.map((a) => ({ id: a.id, name: a.name, n: a._count.projects }))} />
      <SimpleList title="Отрасли" kind="industry" items={industries.map((a) => ({ id: a.id, name: a.name, hint: a.hint, n: a._count.projects }))} />

      <details className="card">
        <summary className="cursor-pointer font-semibold">Мероприятия ({events.length})</summary>
        <ul className="mt-3 space-y-3">
          {[...events, null].map((e) => (
            <li key={e?.id ?? "new"} className={e ? "" : "border-t border-slate-100 pt-3"}>
              <form action={saveEvent} className="grid gap-2 md:grid-cols-6">
                <input type="hidden" name="id" value={e?.id ?? ""} />
                <input name="name" defaultValue={e?.name ?? ""} className="input md:col-span-2" placeholder={e ? "" : "Новое мероприятие"} />
                <input name="organizer" defaultValue={e?.organizer ?? ""} className="input" placeholder="Организатор" />
                <input name="date" type="date" defaultValue={e?.date ? e.date.toISOString().slice(0, 10) : ""} className="input" />
                <input name="city" defaultValue={e?.city ?? ""} className="input" placeholder="Город" />
                <select name="level" defaultValue={e?.level ?? "CITY"} className="input">
                  {Object.entries(eventLevelLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <input name="url" defaultValue={e?.url ?? ""} className="input md:col-span-4" placeholder="Ссылка на сайт" />
                <button className={e ? "btn" : "btn-primary"}>{e ? "Сохранить" : "Добавить"}</button>
                {e && <span className="self-center text-sm text-slate-500">в проектах: {e._count.projects}</span>}
              </form>
            </li>
          ))}
        </ul>
      </details>

      <details className="card">
        <summary className="cursor-pointer font-semibold">Учебные годы ({years.length})</summary>
        <p className="mt-2 text-sm">{years.map((y) => `${y.label} (${y._count.projects})`).join(", ")}</p>
        <form action={addYear} className="mt-3 flex gap-2">
          <input name="startYear" className="input max-w-[12rem]" inputMode="numeric" placeholder="Год начала, например 2027" />
          <button className="btn-primary">Добавить</button>
        </form>
      </details>
    </div>
  );
}
