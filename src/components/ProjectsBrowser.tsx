"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import type { SearchParams, Facets, MultiKey } from "@/lib/search";
import type { ListCard } from "@/lib/projects";
import type { Dictionaries } from "@/lib/dictionaries";
import {
  projectTypeLabel, projectStatusLabel, resultKindLabel, eventLevelLabel,
  lyceumStatusLabel, afterStatusLabel, studentFilterLabel,
} from "@/lib/labels";
import { saveSelection } from "@/app/actions";
import ExportDialog from "@/components/ExportDialog";

type Props = {
  params: SearchParams;
  dict: Dictionaries;
  facets: Facets;
  cards: ListCard[];
  allIds: string[];
  total: number;
  pages: number;
  reasons: Record<string, string>;
  aiEnabled: boolean;
  aiFailed: boolean;
  corrected: string[];
  partial: boolean;
  isAdmin: boolean;
  defaultTitle: string;
  saved: { id: string; name: string; query: string; author: string }[];
};

function qs(p: Partial<SearchParams>) {
  const u = new URLSearchParams();
  if (p.q) u.set("q", p.q);
  if (p.ai) u.set("ai", "1");
  for (const k of ["topic", "aud", "type", "kind", "event", "level", "result", "master", "st", "status"] as MultiKey[])
    for (const v of p[k] ?? []) u.append(k, v);
  if (p.yfrom) u.set("yfrom", String(p.yfrom));
  if (p.yto) u.set("yto", String(p.yto));
  if (p.archive) u.set("archive", "1");
  // сортировку по умолчанию в адрес не пишем: с запросом это «по совпадению», без него «сначала новые»
  if (p.sort && p.sort !== (p.q?.trim() ? "relevance" : "new")) u.set("sort", p.sort);
  if (p.page && p.page > 1) u.set("page", String(p.page));
  if (p.ids?.length) u.set("ids", p.ids.join(","));
  return u.toString();
}

export default function ProjectsBrowser(props: Props) {
  const { params, dict, facets } = props;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(params.q);
  const [view, setView] = useState<"cards" | "table">("cards");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  const go = (next: Partial<SearchParams>) => {
    const merged = { ...params, page: 1, ...next };
    startTransition(() => router.push(`/?${qs(merged)}`, { scroll: false }));
  };

  const toggle = (key: MultiKey, value: string) => {
    const cur = params[key];
    go({ [key]: cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value] } as Partial<SearchParams>);
  };

  const nameOf = useMemo(() => {
    const m: Record<MultiKey, Record<string, string>> = {
      topic: Object.fromEntries(dict.topics.map((t) => [t.id, t.name])),
      aud: Object.fromEntries(dict.audiences.map((t) => [t.id, t.name])),
      kind: Object.fromEntries(dict.kinds.map((t) => [t.id, t.name])),
      event: Object.fromEntries(dict.events.map((t) => [t.id, t.name])),
      master: Object.fromEntries(dict.masters.map((t) => [t.id, t.name])),
      type: projectTypeLabel,
      status: projectStatusLabel,
      result: resultKindLabel,
      level: eventLevelLabel,
      st: studentFilterLabel,
    };
    return m;
  }, [dict]);

  const groupTitle: Record<MultiKey, string> = {
    topic: "Тематика", aud: "Для кого", type: "Тип проекта", kind: "Вид продукта",
    event: "Мероприятие", level: "Уровень мероприятия", result: "Результат", master: "Мастер",
    st: "Студенты", status: "Статус проекта",
  };

  // Короткие подсказки к главным фильтрам: чем одна группа отличается от другой.
  const groupHint: Partial<Record<MultiKey, string>> = {
    topic: "о чём проект", aud: "кому он помогает", type: "где и как делали", kind: "что получилось в итоге",
  };
  const MORE_KEYS: MultiKey[] = ["status", "event", "level", "result", "master", "st"];
  const moreActive = MORE_KEYS.filter((k) => params[k].length).length;

  const yearLabel = (y: number) => dict.years.find((x) => x.startYear === y)?.label ?? `${y}–${y + 1}`;

  const chips: { label: string; remove: () => void }[] = [];
  for (const k of Object.keys(groupTitle) as MultiKey[])
    for (const v of params[k]) chips.push({ label: `${groupTitle[k]}: ${nameOf[k][v] ?? v}`, remove: () => toggle(k, v) });
  if (params.yfrom || params.yto)
    chips.push({
      label: `Учебный год: ${params.yfrom ? yearLabel(params.yfrom) : "…"} — ${params.yto ? yearLabel(params.yto) : "…"}`,
      remove: () => go({ yfrom: undefined, yto: undefined }),
    });
  if (params.archive) chips.push({ label: "Показан архив", remove: () => go({ archive: false }) });
  if (params.ids.length) chips.push({ label: `Выбранные проекты (${params.ids.length})`, remove: () => go({ ids: [] }) });

  const resetAll = () => {
    setQ("");
    go({ q: "", ai: false, topic: [], aud: [], type: [], kind: [], event: [], level: [], result: [], master: [], st: [], status: [], yfrom: undefined, yto: undefined, archive: false, ids: [] });
  };

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    go({ q });
  };

  const allOnPageSelected = props.cards.length > 0 && props.cards.every((c) => selected.has(c.id));
  const toggleSel = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const currentQuery = qs({ ...params, page: 1 });

  const doSave = async () => {
    const r = await saveSelection(saveName, currentQuery);
    if ("error" in r && r.error) setSavedMsg(r.error);
    else {
      setSavedMsg("Подборка сохранена");
      setSaveOpen(false);
      setSaveName("");
      router.refresh();
    }
  };

  const facetGroup = (key: MultiKey, options: { id: string; name: string; hint?: string | null }[]) => (
    <fieldset key={key} className="border-t border-slate-100 py-3" data-testid={`facet-${key}`}>
      <legend className="mb-1 text-sm font-semibold text-slate-800">
        {groupTitle[key]}
        {groupHint[key] && <span className="ml-1 font-normal text-slate-500">— {groupHint[key]}</span>}
      </legend>
      <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
        {options.map((o) => {
          const count = facets[key]?.[o.id] ?? 0;
          const checked = params[key].includes(o.id);
          return (
            <label key={o.id} className={`flex cursor-pointer items-start gap-2 text-sm ${count === 0 && !checked ? "text-slate-400" : ""}`}>
              <input type="checkbox" className="mt-0.5" checked={checked} onChange={() => toggle(key, o.id)} data-testid={`opt-${key}-${o.name}`} />
              <span className="flex-1">
                {o.name}
                {o.hint ? <span className="text-slate-400"> ({o.hint})</span> : null}
              </span>
              <span className="tabular-nums text-slate-500" data-testid={`count-${key}-${o.name}`}>{count}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );

  const enumOpts = (labels: Record<string, string>) => Object.entries(labels).map(([id, name]) => ({ id, name }));

  return (
    <div className="flex flex-col gap-4 lg:flex-row">
      {/* Панель фильтров: слева на компьютере, выезжает на телефоне */}
      <aside
        className={`${filtersOpen ? "fixed inset-0 z-40 overflow-y-auto bg-white p-4" : "hidden"} lg:static lg:block lg:w-72 lg:shrink-0 lg:p-0`}
        data-testid="filters"
      >
        <div className="mb-2 flex items-center justify-between lg:hidden">
          <h2>Фильтры</h2>
          <button className="btn" onClick={() => setFiltersOpen(false)}>Показать результаты ({props.total})</button>
        </div>
        <div className="card p-3">
          {facetGroup("topic", dict.topics)}
          {facetGroup("aud", dict.audiences)}
          <fieldset className="border-t border-slate-100 py-3" data-testid="facet-year">
            <legend className="mb-1 text-sm font-semibold text-slate-800">Учебный год</legend>
            <div className="flex items-center gap-2 text-sm">
              <label className="sr-only" htmlFor="yfrom">С</label>
              <select id="yfrom" className="input" value={params.yfrom ?? ""} onChange={(e) => go({ yfrom: e.target.value ? Number(e.target.value) : undefined })} data-testid="year-from">
                <option value="">с …</option>
                {dict.years.map((y) => (
                  <option key={y.id} value={y.startYear}>{y.label} ({facets.year?.[y.startYear] ?? 0})</option>
                ))}
              </select>
              <span>—</span>
              <label className="sr-only" htmlFor="yto">По</label>
              <select id="yto" className="input" value={params.yto ?? ""} onChange={(e) => go({ yto: e.target.value ? Number(e.target.value) : undefined })} data-testid="year-to">
                <option value="">по …</option>
                {dict.years.map((y) => (
                  <option key={y.id} value={y.startYear}>{y.label} ({facets.year?.[y.startYear] ?? 0})</option>
                ))}
              </select>
            </div>
          </fieldset>
          {facetGroup("type", enumOpts(projectTypeLabel))}
          {facetGroup("kind", dict.kinds)}
          <details className="group border-t border-slate-100 pt-3" open={moreActive > 0} data-testid="more-filters">
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-slate-800 [&::-webkit-details-marker]:hidden">
              <span>Ещё фильтры{moreActive ? ` · выбрано ${moreActive}` : ""}</span>
              <span aria-hidden className="text-slate-400 transition-transform group-open:rotate-180">▾</span>
            </summary>
            <p className="muted mt-1">Статус, мероприятие, результат, мастер, судьба студентов.</p>
            {facetGroup("status", enumOpts(projectStatusLabel))}
            {facetGroup("event", dict.events)}
            {facetGroup("level", enumOpts(eventLevelLabel))}
            {facetGroup("result", enumOpts(resultKindLabel))}
            {facetGroup("master", dict.masters)}
            {facetGroup("st", enumOpts(studentFilterLabel))}
          </details>
          <label className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3 text-sm">
            <input type="checkbox" checked={params.archive} onChange={() => go({ archive: !params.archive })} data-testid="show-archive" />
            Показать архив
          </label>
        </div>

        {props.saved.length > 0 && (
          <div className="card mt-4 p-3">
            <h2 className="mb-2 text-sm">Сохранённые подборки</h2>
            <ul className="space-y-1 text-sm">
              {props.saved.map((s) => (
                <li key={s.id}>
                  <Link className="link" href={`/?${s.query}`} data-testid="saved-selection-link">{s.name}</Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>

      <section className="min-w-0 flex-1">
        <form onSubmit={submitSearch} className="card mb-3 flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
          <input
            className="input text-base"
            placeholder={params.ai ? "Опишите обычными словами, например: что-то про корма для скота" : "Поиск: тема, слово из описания, мероприятие, ФИО…"}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            data-testid="search-input"
            aria-label="Поиск"
          />
          <div className="flex items-center gap-3">
            {props.aiEnabled && (
              <label className="flex shrink-0 items-center gap-2 text-sm" data-testid="ai-toggle-label">
                <input type="checkbox" checked={params.ai} onChange={() => go({ ai: !params.ai, q })} data-testid="ai-toggle" />
                Искать по смыслу
              </label>
            )}
            <button className="btn-primary shrink-0" type="submit" data-testid="search-submit">Найти</button>
          </div>
        </form>

        {props.aiFailed && (
          <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" data-testid="ai-fallback">
            Поиск по смыслу сейчас недоступен, показаны результаты обычного поиска.
          </div>
        )}
        {props.corrected.length > 0 && !params.ai && (
          <p className="muted mb-2" data-testid="corrected">Учтены опечатки: ищем также «{props.corrected.join("», «")}».</p>
        )}
        {props.partial && !params.ai && props.total > 0 && (
          <p className="muted mb-2" data-testid="partial">Проектов со всеми словами запроса нет. Показаны те, где совпало больше всего слов.</p>
        )}

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button className="btn lg:hidden" onClick={() => setFiltersOpen(true)}>Фильтры {chips.length ? `(${chips.length})` : ""}</button>
          {chips.map((c) => (
            <span key={c.label} className="chip" data-testid="filter-chip">
              {c.label}
              <button aria-label={`Снять фильтр ${c.label}`} onClick={c.remove} className="ml-0.5 text-brand-700 hover:text-red-700">×</button>
            </span>
          ))}
          {(chips.length > 0 || params.q) && (
            <button className="text-sm text-slate-600 underline" onClick={resetAll} data-testid="reset-all">Сбросить всё</button>
          )}
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-700" data-testid="total">
            Найдено проектов: <b>{props.total}</b>
          </span>
          {pending && <span className="muted">Обновляю…</span>}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <select className="input w-auto" value={params.sort} onChange={(e) => go({ sort: e.target.value as SearchParams["sort"] })} aria-label="Сортировка">
              {params.q.trim() && <option value="relevance">По совпадению</option>}
              <option value="new">Сначала новые</option>
              <option value="title">По названию</option>
              <option value="result">По результату</option>
            </select>
            <div className="flex overflow-hidden rounded-lg border border-slate-300 text-sm">
              <button className={`px-3 py-2 ${view === "cards" ? "bg-brand-600 text-white" : "bg-white"}`} onClick={() => setView("cards")}>Карточки</button>
              <button className={`px-3 py-2 ${view === "table" ? "bg-brand-600 text-white" : "bg-white"}`} onClick={() => setView("table")} data-testid="view-table">Таблица</button>
            </div>
            <Link className="btn-primary" href="/projects/new">+ Добавить проект</Link>
          </div>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={allOnPageSelected}
              onChange={() =>
                setSelected((s) => {
                  const n = new Set(s);
                  if (allOnPageSelected) props.cards.forEach((c) => n.delete(c.id));
                  else props.cards.forEach((c) => n.add(c.id));
                  return n;
                })
              }
              data-testid="select-page"
            />
            Выбрать все на странице
          </label>
          <span className="text-slate-500" data-testid="selected-count">Выбрано: {selected.size}</span>
          <button className="btn" onClick={() => setExportOpen(true)} data-testid="open-export">
            {selected.size ? `Печать / выгрузка выбранных (${selected.size})` : "Печать / выгрузка списка"}
          </button>
          {selected.size > 0 && <button className="text-slate-600 underline" onClick={() => setSelected(new Set())}>Снять выбор</button>}
          <button className="btn" onClick={() => setSaveOpen((x) => !x)} data-testid="open-save-selection">Сохранить подборку</button>
          <button
            className="btn"
            onClick={() => {
              navigator.clipboard?.writeText(window.location.href);
              setSavedMsg("Ссылка скопирована");
            }}
          >
            Скопировать ссылку
          </button>
          {savedMsg && <span className="text-green-700" data-testid="save-msg">{savedMsg}</span>}
        </div>

        {saveOpen && (
          <div className="card mb-3 flex flex-col gap-2 p-3 sm:flex-row">
            <input className="input" placeholder="Например: Минобр — инклюзия, декабрь 2026" value={saveName} onChange={(e) => setSaveName(e.target.value)} data-testid="selection-name" />
            <button className="btn-primary" onClick={doSave} data-testid="save-selection">Сохранить</button>
          </div>
        )}

        {props.total === 0 ? (
          <div className="card text-sm" data-testid="empty">
            <p className="mb-2 font-medium">Ничего не нашлось.</p>
            <ul className="space-y-1">
              {props.aiEnabled && !params.ai && params.q && (
                <li>
                  <button className="link text-brand-700 underline" onClick={() => go({ ai: true })}>Попробуйте поиск по смыслу</button>
                </li>
              )}
              {chips.map((c) => (
                <li key={c.label}>
                  <button className="text-brand-700 underline" onClick={c.remove}>Снять фильтр «{c.label}»</button>
                </li>
              ))}
              {!chips.length && !params.ai && <li className="text-slate-600">Попробуйте другое слово или более короткий запрос.</li>}
            </ul>
          </div>
        ) : view === "cards" ? (
          <ul className="grid gap-3 md:grid-cols-2" data-testid="results">
            {props.cards.map((c) => (
              <li key={c.id} className="card flex gap-3" data-testid="project-card" data-project-id={c.id}>
                <input type="checkbox" className="mt-1.5" checked={selected.has(c.id)} onChange={() => toggleSel(c.id)} aria-label={`Выбрать ${c.title}`} data-testid="select-project" />
                <div className="min-w-0 flex-1">
                  <Link href={`/projects/${c.id}`} className="block text-base font-semibold text-brand-700 hover:underline" data-testid="project-title">{c.title}</Link>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <span className="badge">{projectTypeLabel[c.type]}</span>
                    <span className="badge">{c.year}</span>
                    {c.archived && <span className="badge bg-amber-100 text-amber-900">В архиве</span>}
                    {c.topics.map((t) => <span key={t} className="chip">{t}</span>)}
                  </div>
                  {props.reasons[c.id] && (
                    <p className="mt-2 rounded-md bg-green-50 p-2 text-sm text-green-900" data-testid="ai-reason">Почему подходит: {props.reasons[c.id]}</p>
                  )}
                  {(c.event || c.resultKind) && (
                    <p className="mt-2 text-sm text-slate-700">
                      {c.event ? `${c.event.name} (${eventLevelLabel[c.event.level]})` : ""}
                      {c.event && c.resultKind ? " · " : ""}
                      {c.resultKind ? resultKindLabel[c.resultKind] : ""}
                    </p>
                  )}
                  <p className="mt-1 text-sm text-slate-600">Мастер: {c.masters.join(", ")}</p>
                  {c.students.length > 0 && (
                    <p className="mt-1 text-sm text-slate-600">
                      Студенты:{" "}
                      {c.students.map((s, i) => (
                        <span key={s.id}>
                          {i > 0 ? "; " : ""}
                          {s.name} — {lyceumStatusLabel[s.lyceumStatus]}
                          {s.lyceumStatus === "GRADUATE" ? `, ${afterStatusLabel[s.afterStatus].toLowerCase()}${s.afterPlace ? ` (${s.afterPlace})` : ""}` : ""}
                        </span>
                      ))}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white" data-testid="results-table">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-2"></th>
                  <th className="p-2">Название</th>
                  <th className="p-2">Тип</th>
                  <th className="p-2">Тематики</th>
                  <th className="p-2">Год</th>
                  <th className="p-2">Мероприятие и результат</th>
                  <th className="p-2">Мастер</th>
                  <th className="p-2">Студенты</th>
                </tr>
              </thead>
              <tbody>
                {props.cards.map((c) => (
                  <tr key={c.id} className="border-t border-slate-100 align-top" data-testid="project-row">
                    <td className="p-2"><input type="checkbox" checked={selected.has(c.id)} onChange={() => toggleSel(c.id)} aria-label={`Выбрать ${c.title}`} /></td>
                    <td className="p-2">
                      <Link className="font-medium text-brand-700 hover:underline" href={`/projects/${c.id}`}>{c.title}</Link>
                      {props.reasons[c.id] && <div className="text-xs text-green-800">{props.reasons[c.id]}</div>}
                    </td>
                    <td className="p-2">{projectTypeLabel[c.type]}</td>
                    <td className="p-2">{c.topics.join(", ")}</td>
                    <td className="p-2 whitespace-nowrap">{c.year}</td>
                    <td className="p-2">{[c.event?.name, c.resultKind ? resultKindLabel[c.resultKind] : null].filter(Boolean).join(" · ")}</td>
                    <td className="p-2">{c.masters.join(", ")}</td>
                    <td className="p-2">{c.students.map((s) => `${s.name} (${lyceumStatusLabel[s.lyceumStatus].toLowerCase()})`).join("; ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {props.pages > 1 && (
          <nav className="mt-4 flex flex-wrap items-center gap-2 text-sm" aria-label="Страницы">
            {Array.from({ length: props.pages }, (_, i) => i + 1).map((n) => (
              <Link key={n} href={`/?${qs({ ...params, page: n })}`} className={`rounded-md border px-3 py-1 ${n === params.page ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 bg-white"}`}>
                {n}
              </Link>
            ))}
          </nav>
        )}
      </section>

      {exportOpen && (
        <ExportDialog
          onClose={() => setExportOpen(false)}
          query={selected.size ? qs({ ids: [...selected], archive: params.archive }) : currentQuery}
          count={selected.size || props.total}
          defaultTitle={props.defaultTitle}
          isAdmin={props.isAdmin}
        />
      )}
    </div>
  );
}
