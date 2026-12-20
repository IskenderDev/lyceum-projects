"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, useTransition } from "react";
import type { SearchParams, Facets, MultiKey } from "@/lib/search";
import type { ListCard } from "@/lib/projects";
import type { Dictionaries } from "@/lib/dictionaries";
import {
  projectTypeLabel, projectStatusLabel, resultKindLabel, eventLevelLabel,
  lyceumStatusLabel, afterStatusLabel, studentFilterLabel,
} from "@/lib/labels";
import { saveSelection } from "@/app/actions";
import ExportDialog from "@/components/ExportDialog";
import { FacetOptions, FilterPopover, YearChips, Sheet, Section, type Option } from "@/components/Filters";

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

function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

export default function ProjectsBrowser(props: Props) {
  const { params, dict, facets } = props;
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(params.q);
  const [view, setView] = useState<"cards" | "table">("cards");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sheetOpen, setSheetOpen] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);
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
    topic: "О чём проект", aud: "Кому он помогает", type: "Где и как делали", kind: "Что получилось в итоге",
  };

  const yearLabel = (y: number) => dict.years.find((x) => x.startYear === y)?.label ?? `${y}–${y + 1}`;

  const chips: { label: string; full: string; remove: () => void }[] = [];
  for (const k of Object.keys(groupTitle) as MultiKey[])
    for (const v of params[k]) {
      const name = nameOf[k][v] ?? v;
      chips.push({ label: name, full: `${groupTitle[k]}: ${name}`, remove: () => toggle(k, v) });
    }
  if (params.yfrom || params.yto) {
    const label = params.yfrom === params.yto ? yearLabel(params.yfrom!) : `${params.yfrom ? yearLabel(params.yfrom) : "…"} — ${params.yto ? yearLabel(params.yto) : "…"}`;
    chips.push({ label, full: `Учебный год: ${label}`, remove: () => go({ yfrom: undefined, yto: undefined }) });
  }
  if (params.archive) chips.push({ label: "С архивом", full: "Показан архив", remove: () => go({ archive: false }) });
  if (params.ids.length) chips.push({ label: `Выбранные проекты: ${params.ids.length}`, full: "Выбранные проекты", remove: () => go({ ids: [] }) });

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

  const enumOpts = (labels: Record<string, string>): Option[] => Object.entries(labels).map(([id, name]) => ({ id, name }));
  const groupOptions: Record<MultiKey, Option[]> = {
    topic: dict.topics, aud: dict.audiences, type: enumOpts(projectTypeLabel), kind: dict.kinds,
    status: enumOpts(projectStatusLabel), event: dict.events, level: enumOpts(eventLevelLabel),
    result: enumOpts(resultKindLabel), master: dict.masters, st: enumOpts(studentFilterLabel),
  };
  // Самые частые фильтры получают свои кнопки, остальные живут в шторке «Все фильтры».
  const POPOVER_KEYS: MultiKey[] = ["topic", "aud"];
  const SHEET_KEYS: MultiKey[] = ["topic", "aud", "type", "kind", "status", "event", "level", "result", "master", "st"];
  const sheetOnlyActive = SHEET_KEYS.filter((k) => !POPOVER_KEYS.includes(k) && params[k].length).length + (params.archive ? 1 : 0);
  const activeCount = SHEET_KEYS.filter((k) => params[k].length).length + (params.yfrom || params.yto ? 1 : 0) + (params.archive ? 1 : 0);

  // Короткая подпись выбранного на кнопке: «Экология» или «Экология +1».
  const valueOf = (k: MultiKey) => {
    const v = params[k];
    if (!v.length) return undefined;
    const first = nameOf[k][v[0]] ?? v[0];
    return v.length > 1 ? `${first} +${v.length - 1}` : first;
  };
  const shortYear = (y: number) => `${y}–${String(y + 1).slice(2)}`;
  const yearValue =
    params.yfrom || params.yto
      ? params.yfrom === params.yto
        ? yearLabel(params.yfrom!)
        : `${params.yfrom ? shortYear(params.yfrom) : "…"} — ${params.yto ? shortYear(params.yto) : "…"}`
      : undefined;
  const setYears = (yfrom?: number, yto?: number) => go({ yfrom, yto });
  const popoverState = (key: string) => ({
    open: openKey === key,
    onOpenChange: (o: boolean) => setOpenKey(o ? key : null),
  });
  const closeSheet = useCallback(() => setSheetOpen(false), []);

  // Шторка со всеми фильтрами. Метки для тестов только у групп, которых нет в кнопках сверху.
  const sheetSections = (
    <>
      {SHEET_KEYS.slice(0, 2).map((k) => (
        <Section key={k} title={groupTitle[k]} hint={groupHint[k]} count={params[k].length}>
          <FacetOptions options={groupOptions[k]} counts={facets[k]} selected={params[k]} onToggle={(id) => toggle(k, id)} />
        </Section>
      ))}
      <Section title="Учебный год" count={params.yfrom || params.yto ? 1 : 0}>
        <YearChips years={dict.years} counts={facets.year} yfrom={params.yfrom} yto={params.yto} onChange={setYears} />
      </Section>
      {SHEET_KEYS.slice(2).map((k) => (
        <Section key={k} title={groupTitle[k]} hint={groupHint[k]} count={params[k].length} defaultOpen={k === "type" || k === "kind"}>
          <FacetOptions options={groupOptions[k]} counts={facets[k]} selected={params[k]} onToggle={(id) => toggle(k, id)} testKey={k} />
        </Section>
      ))}
      <label className="flex min-h-12 cursor-pointer items-center gap-3 text-sm text-slate-800">
        <input type="checkbox" className="size-4 accent-brand-600" checked={params.archive} onChange={() => go({ archive: !params.archive })} data-testid="show-archive" />
        Показывать проекты из архива
      </label>
    </>
  );

  return (
    <div>
      <section className="min-w-0">
        <form onSubmit={submitSearch} className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-slate-400">
              <circle cx="8.5" cy="8.5" r="5.75" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <path d="m13 13 4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            <input
              className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-12 pr-4 text-base text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-100"
              placeholder={params.ai ? "Опишите обычными словами: что-то про корма для скота…" : "Тема, слово из описания, мероприятие или ФИО…"}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              name="q"
              autoComplete="off"
              data-testid="search-input"
              aria-label="Поиск по проектам"
            />
          </div>
          <div className="flex items-center gap-4">
            {props.aiEnabled && (
              <label className="flex shrink-0 cursor-pointer items-center gap-2.5 text-sm text-slate-700" data-testid="ai-toggle-label">
                <span className="relative inline-flex">
                  <input
                    type="checkbox"
                    role="switch"
                    className="peer h-6 w-10 cursor-pointer appearance-none rounded-full bg-slate-300 transition-colors checked:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                    checked={params.ai}
                    onChange={() => go({ ai: !params.ai, q })}
                    data-testid="ai-toggle"
                  />
                  <span aria-hidden className="pointer-events-none absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-4" />
                </span>
                Искать по смыслу
              </label>
            )}
            <button className="btn-primary h-12 shrink-0 rounded-xl px-5 text-[15px] max-sm:flex-1" type="submit" data-testid="search-submit">Найти</button>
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

        {/* Фильтры: частые в кнопках с окнами, остальные в шторке. На телефоне одна кнопка. */}
        <div className="mb-3 hidden flex-wrap items-center gap-2 lg:flex" data-testid="filters">
          {POPOVER_KEYS.map((k) => (
            <FilterPopover
              key={k} label={groupTitle[k]} value={valueOf(k)} active={params[k].length > 0} title={groupTitle[k]} hint={groupHint[k]} testKey={k}
              onClear={() => go({ [k]: [] } as Partial<SearchParams>)} {...popoverState(k)}
            >
              <FacetOptions options={groupOptions[k]} counts={facets[k]} selected={params[k]} onToggle={(id) => toggle(k, id)} testKey={k} />
            </FilterPopover>
          ))}
          <FilterPopover
            label="Учебный год" value={yearValue} active={!!yearValue} title="Учебный год" hint="Один год или период" testKey="year"
            onClear={() => go({ yfrom: undefined, yto: undefined })} {...popoverState("year")}
          >
            <div className="px-2 pb-1">
              <YearChips years={dict.years} counts={facets.year} yfrom={params.yfrom} yto={params.yto} onChange={setYears} withTestIds />
            </div>
          </FilterPopover>
          <button
            type="button"
            className={`filter-btn ${sheetOnlyActive ? "filter-btn-on" : ""}`}
            onClick={() => setSheetOpen(true)}
            data-testid="more-filters"
          >
            <svg aria-hidden viewBox="0 0 20 20" className="size-4">
              <path d="M3 6h8M15 6h2M3 14h2M9 14h8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              <circle cx="13" cy="6" r="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <circle cx="7" cy="14" r="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
            </svg>
            Все фильтры
            {sheetOnlyActive > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-brand-600 px-1.5 text-xs font-semibold text-white">{sheetOnlyActive}</span>}
          </button>
        </div>

        <div className="mb-3 lg:hidden">
          <button type="button" className="filter-btn w-full justify-center" onClick={() => setSheetOpen(true)}>
            <svg aria-hidden viewBox="0 0 20 20" className="size-4">
              <path d="M3 6h8M15 6h2M3 14h2M9 14h8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              <circle cx="13" cy="6" r="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
              <circle cx="7" cy="14" r="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
            </svg>
            Фильтры
            {activeCount > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-brand-600 px-1.5 text-xs font-semibold text-white">{activeCount}</span>}
          </button>
        </div>

        {chips.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {chips.map((c) => (
              <span key={c.full} className="inline-flex h-8 items-center gap-1 rounded-lg bg-brand-50 pl-3 pr-1 text-sm text-brand-700" title={c.full} data-testid="filter-chip">
                {c.label}
                <button aria-label={`Снять фильтр «${c.full}»`} onClick={c.remove} className="grid size-6 place-items-center rounded-md text-brand-700/70 hover:bg-brand-100 hover:text-brand-700">
                  <svg aria-hidden viewBox="0 0 12 12" className="size-3"><path d="m3 3 6 6M9 3 3 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
                </button>
              </span>
            ))}
            <button className="h-8 px-2 text-sm text-slate-500 hover:text-slate-900" onClick={resetAll} data-testid="reset-all">Сбросить</button>
          </div>
        )}
        {!chips.length && params.q && (
          <div className="mb-3">
            <button className="h-8 text-sm text-slate-500 hover:text-slate-900" onClick={resetAll} data-testid="reset-all">Очистить поиск</button>
          </div>
        )}

        {props.saved.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="text-slate-500">Подборки:</span>
            {props.saved.map((s) => (
              <Link key={s.id} className="link" href={`/?${s.query}`} data-testid="saved-selection-link">{s.name}</Link>
            ))}
          </div>
        )}

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-[15px] text-slate-600" data-testid="total">
            Найдено <b className="font-semibold text-slate-900">{props.total}</b> {plural(props.total, "проект", "проекта", "проектов")}
          </span>
          {pending && <span className="muted" aria-live="polite">Обновляю…</span>}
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

      <Sheet
        open={sheetOpen}
        onClose={closeSheet}
        title="Все фильтры"
        footer={
          <>
            {activeCount > 0 && (
              <button type="button" className="btn min-h-11" onClick={resetAll}>Сбросить</button>
            )}
            <button type="button" className="btn-primary min-h-11 flex-1" onClick={closeSheet}>
              {pending ? "Обновляю…" : `Показать ${props.total} ${plural(props.total, "проект", "проекта", "проектов")}`}
            </button>
          </>
        }
      >
        {sheetSections}
      </Sheet>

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
