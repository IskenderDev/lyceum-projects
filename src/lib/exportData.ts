import type { Viewer } from "@/lib/access";
import { parseSearchParams, runSearch } from "@/lib/search";
import { aiEnabled, aiSearch } from "@/lib/ai";
import { loadFullProjects, type FullProject } from "@/lib/projects";
import { fmtDate, lyceumShortName, projectTypeLabel, resultKindLabel, eventLevelLabel, projectStatusLabel, studentRoleLabel } from "@/lib/labels";

export type ExportOptions = {
  view: "cards" | "table";
  group: "topic" | "year" | "none";
  contacts: boolean;
  title: string;
};

export type ExportGroup = { name: string; projects: FullProject[] };

export type ExportData = ExportOptions & {
  lyceum: string;
  date: string;
  projects: FullProject[];
  groups: ExportGroup[];
  /** Колонка контактов есть, только если пользователь сам поставил галочку. */
  showContacts: boolean;
};

export async function loadExport(sp: URLSearchParams, viewer: Viewer): Promise<ExportData> {
  const params = parseSearchParams(sp);
  const ai = aiEnabled() && params.ai;
  if (!ai) params.ai = false;
  const outcome = await runSearch(params, { aiSearch: ai ? aiSearch : undefined });
  const contacts = sp.get("contacts") === "1";
  const projects = await loadFullProjects(outcome.ids, viewer, { includeContacts: contacts });
  const opts: ExportOptions = {
    view: sp.get("view") === "cards" ? "cards" : "table",
    group: (["topic", "year", "none"] as const).find((g) => g === sp.get("group")) ?? "none",
    contacts,
    title: (sp.get("title") || "Проекты студентов").slice(0, 200),
  };
  return {
    ...opts,
    lyceum: lyceumShortName(),
    date: fmtDate(new Date()),
    projects,
    groups: groupProjects(projects, opts.group, params.topic),
    showContacts: contacts,
  };
}

/** Группирует проекты. Проект с несколькими тематиками попадает в одну группу: в первую из выбранных в фильтре, иначе в свою первую. */
export function groupProjects(projects: FullProject[], group: ExportOptions["group"], topicFilter: string[]): ExportGroup[] {
  if (group === "none") return [{ name: "", projects }];
  const map = new Map<string, { sort: number | string; projects: FullProject[] }>();
  for (const p of projects) {
    let key: string;
    let sort: number | string;
    if (group === "year") {
      key = p.year.label;
      sort = -p.year.startYear;
    } else {
      const t = p.topics.find((x) => topicFilter.includes(x.id)) ?? p.topics[0];
      key = t?.name ?? "Без тематики";
      sort = key;
    }
    if (!map.has(key)) map.set(key, { sort, projects: [] });
    map.get(key)!.projects.push(p);
  }
  return [...map.entries()]
    .sort((a, b) => (typeof a[1].sort === "number" ? (a[1].sort as number) - (b[1].sort as number) : String(a[1].sort).localeCompare(String(b[1].sort), "ru")))
    .map(([name, v]) => ({ name, projects: v.projects }));
}

/* Общие строки, чтобы PDF и Word совпадали по содержанию. */

export function subtitleLine(p: FullProject) {
  return [projectTypeLabel[p.type], p.topics.map((t) => t.name).join(", "), p.year.label].join(" · ");
}

export function resultLine(p: FullProject) {
  return [p.resultKind ? resultKindLabel[p.resultKind] : "", p.resultText ?? ""].filter(Boolean).join(", ");
}

export function eventLine(p: FullProject) {
  if (!p.event) return "";
  return `${p.event.name} (${eventLevelLabel[p.event.level]}${p.event.date ? `, ${fmtDate(p.event.date)}` : ""})`;
}

export function cardFields(p: FullProject): [string, string][] {
  const rows: [string, string][] = [
    ["Для кого", p.audiences.map((a) => a.name).join(", ")],
    ["Вид продукта", p.productKind.name],
    ["Отрасль", p.industry?.name ?? ""],
    ["Мероприятие", eventLine(p)],
    ["Результат", resultLine(p)],
    ["Статус", projectStatusLabel[p.status]],
    ["Технологии", p.technologies.join(", ")],
    ["Ключевые слова", p.keywords.join(", ")],
    ["Ссылки", p.links.join("\n")],
  ];
  return rows.filter(([, v]) => v);
}

export function contactLine(s: FullProject["students"][number]) {
  if (!s.contactsVisible) return "";
  return [s.phone, s.telegram, s.email].filter(Boolean).join(", ");
}

export function studentRole(s: FullProject["students"][number]) {
  return studentRoleLabel[s.role];
}

export function mastersLine(p: FullProject) {
  return p.masters.map((m) => m.name).join(", ");
}

export function tableColumns(showContacts: boolean) {
  const cols = ["№", "Название", "Тип", "Тематики", "Год", "Мероприятие и результат", "Студенты", "Мастер"];
  if (showContacts) cols.push("Контакты");
  return cols;
}

export function tableRow(p: FullProject, n: number, showContacts: boolean): string[] {
  const row = [
    String(n),
    p.title,
    projectTypeLabel[p.type].replace("/", "/\u200b"),
    p.topics.map((t) => t.name).join(", "),
    p.year.label,
    [eventLine(p), resultLine(p)].filter(Boolean).join("; "),
    p.students.map((s) => s.name).join(", "),
    mastersLine(p),
  ];
  if (showContacts) row.push(p.students.map((s) => (contactLine(s) ? `${s.name}: ${contactLine(s)}` : "")).filter(Boolean).join("\n"));
  return row;
}
