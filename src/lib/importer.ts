import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { saveProject, type ProjectFormData, type FormStudent } from "@/app/projects/save";
import { projectTypeLabel, projectStatusLabel, resultKindLabel, studentRoleLabel, lyceumStatusLabel, afterStatusLabel } from "@/lib/labels";

/**
 * Формат импорта (JSON):
 * { "projects": [ ImportProject, ... ] }  или просто массив ImportProject.
 * Значения списков можно писать по-русски, как в интерфейсе («Хакатон», «Победитель, 1 место»).
 */
export type ImportStudent = {
  lastName: string; firstName: string; middleName?: string; group: string; gradYear: number | string;
  role?: string; lyceumStatus?: string; afterStatus?: string; afterPlace?: string;
  phone?: string; telegram?: string; email?: string; consent?: boolean; consentByParent?: boolean;
};
export type ImportProject = {
  title: string; summary: string; type: string; topics: string[]; audiences: string[]; productKind: string;
  industry?: string; event?: string; result?: string; resultText?: string; year: string; status: string;
  keywords?: string[]; technologies?: string[]; links?: string[]; isPublic?: boolean; masters?: string[]; students?: ImportStudent[];
};

export type ImportReport = {
  created: number;
  errors: { row: number; title: string; messages: string[] }[];
  /** Проект добавлен, но часть значений не распознана и заменена на значение по умолчанию. */
  warnings: { row: number; title: string; messages: string[] }[];
  addedToDictionaries: string[];
};

function fromLabel<T extends Record<string, string>>(labels: T, value: string | undefined): keyof T | "" {
  if (!value) return "";
  const v = value.trim().toLowerCase();
  for (const [k, l] of Object.entries(labels)) if (k.toLowerCase() === v || l.toLowerCase() === v) return k as keyof T;
  return "";
}

const list = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(String).map((s) => s.trim()).filter(Boolean) : typeof v === "string" ? v.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean) : [];

export async function importProjects(items: ImportProject[], adminId: string): Promise<ImportReport> {
  const report: ImportReport = { created: 0, errors: [], warnings: [], addedToDictionaries: [] };
  const findOrCreate = async (
    model: "topic" | "audience" | "productKind" | "industry" | "event",
    name: string,
  ): Promise<string> => {
    const m = prisma[model] as unknown as {
      findFirst: (a: object) => Promise<{ id: string } | null>;
      create: (a: object) => Promise<{ id: string }>;
    };
    const found = await m.findFirst({ where: { name: { equals: name.trim(), mode: "insensitive" } } });
    if (found) return found.id;
    const created = await m.create({ data: { name: name.trim() } });
    report.addedToDictionaries.push(`${model}: ${name.trim()}`);
    return created.id;
  };
  const users = await prisma.user.findMany({ select: { id: true, email: true, name: true } });

  for (const [i, raw] of items.entries()) {
    const row = i + 1;
    const p = raw as ImportProject;
    const notes: string[] = [];
    const pick = <T extends Record<string, string>>(labels: T, value: string | undefined, what: string, fallback: keyof T | "") => {
      const k = fromLabel(labels, value);
      if (value && !k) notes.push(`В поле «${what}» значение «${value}» не распознано${fallback ? `, поставлено «${labels[fallback as keyof T]}»` : ""}.`);
      return k || fallback;
    };
    try {
      const yearLabel = String(p.year ?? "").replace(/[-—]/g, "–").trim();
      const start = Number(yearLabel.slice(0, 4));
      let year = await prisma.academicYear.findFirst({ where: { OR: [{ label: yearLabel }, ...(start ? [{ startYear: start }] : [])] } });
      if (!year && start >= 2000 && start <= 2100) {
        year = await prisma.academicYear.create({ data: { startYear: start, label: `${start}–${start + 1}` } });
        report.addedToDictionaries.push(`учебный год: ${year.label}`);
      }
      const masterIds = list(p.masters)
        .map((m) => users.find((u) => u.email.toLowerCase() === m.toLowerCase() || u.name.toLowerCase() === m.toLowerCase())?.id)
        .filter((x): x is string => !!x);
      for (const m of list(p.masters)) if (!users.some((u) => u.email.toLowerCase() === m.toLowerCase() || u.name.toLowerCase() === m.toLowerCase())) notes.push(`Мастер «${m}» не найден среди пользователей.`);
      const students: FormStudent[] = (p.students ?? []).map((s) => ({
        role: pick(studentRoleLabel, s.role, "Роль студента", "DEVELOPER") as FormStudent["role"],
        new: {
          lastName: s.lastName ?? "", firstName: s.firstName ?? "", middleName: s.middleName ?? "", group: String(s.group ?? ""), gradYear: s.gradYear,
          lyceumStatus: (fromLabel(lyceumStatusLabel, s.lyceumStatus) || "STUDYING") as never,
          afterStatus: (fromLabel(afterStatusLabel, s.afterStatus) || "IN_LYCEUM") as never,
          afterPlace: s.afterPlace ?? "", phone: s.phone ?? "", telegram: s.telegram ?? "", email: s.email ?? "",
          consent: s.consent === true || String(s.consent).toLowerCase() === "да", consentByParent: s.consentByParent ?? true,
        },
      }));
      const data: ProjectFormData = {
        title: String(p.title ?? ""), summary: String(p.summary ?? ""),
        type: fromLabel(projectTypeLabel, p.type) as ProjectFormData["type"],
        productKindId: p.productKind ? await findOrCreate("productKind", p.productKind) : "",
        industryId: p.industry ? await findOrCreate("industry", p.industry) : "",
        eventId: p.event ? await findOrCreate("event", p.event) : "",
        resultKind: pick(resultKindLabel, p.result, "Результат", "") as ProjectFormData["resultKind"],
        resultText: p.resultText ?? "",
        yearId: year?.id ?? "",
        status: pick(projectStatusLabel, p.status, "Статус", "DONE") as ProjectFormData["status"],
        isPublic: !!p.isPublic,
        links: list(p.links),
        topicIds: await Promise.all(list(p.topics).map((t) => findOrCreate("topic", t))),
        audienceIds: await Promise.all(list(p.audiences).map((t) => findOrCreate("audience", t))),
        keywords: list(p.keywords), technologies: list(p.technologies),
        masterIds: masterIds.length ? masterIds : [adminId],
        students,
      };
      const r = await saveProject(null, data);
      if (r.ok) {
        report.created++;
        if (notes.length) report.warnings.push({ row, title: data.title, messages: notes });
      }
      else report.errors.push({ row, title: data.title || "(без названия)", messages: [...Object.values(r.errors), ...notes] });
    } catch (e) {
      report.errors.push({ row, title: String(p?.title ?? ""), messages: [`Не удалось прочитать строку: ${(e as Error).message}`] });
    }
  }
  return report;
}

/* ---------------- Excel ---------------- */

export const EXCEL_COLUMNS = [
  ["title", "Название"], ["summary", "Описание"], ["type", "Тип"], ["topics", "Тематики (через запятую)"], ["audiences", "Для кого (через запятую)"],
  ["productKind", "Вид продукта"], ["industry", "Отрасль"], ["event", "Мероприятие"], ["result", "Результат"], ["resultText", "Результат подробнее"],
  ["year", "Учебный год"], ["status", "Статус"], ["keywords", "Ключевые слова"], ["technologies", "Технологии"], ["links", "Ссылки"],
  ["masters", "Мастера (почта)"], ["students", "Студенты: Фамилия Имя Отчество; группа; год выпуска; роль; согласие (да/нет) — каждый с новой строки"],
] as const;

const cellText = (v: ExcelJS.CellValue): string => {
  if (v === null || v === undefined) return "";
  if (typeof v === "object" && "richText" in v) return v.richText.map((r) => r.text).join("");
  if (typeof v === "object" && "text" in v) return String(v.text);
  if (typeof v === "object" && "result" in v) return String(v.result ?? "");
  return String(v);
};

export async function parseExcel(buf: ArrayBuffer): Promise<ImportProject[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets[0];
  const out: ImportProject[] = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const get = (i: number) => cellText(row.getCell(i + 1).value).trim();
    if (!get(0)) return;
    const rec: Record<string, unknown> = {};
    EXCEL_COLUMNS.forEach(([k], i) => (rec[k] = get(i)));
    rec.students = String(rec.students || "")
      .split(/\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [fio = "", group = "", gradYear = "", role = "", consent = ""] = l.split(";").map((x) => x.trim());
        const [lastName = "", firstName = "", ...rest] = fio.split(/\s+/);
        return { lastName, firstName, middleName: rest.join(" "), group, gradYear, role, consent: consent.toLowerCase() === "да" };
      });
    out.push(rec as unknown as ImportProject);
  });
  return out;
}

export async function excelTemplate(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Проекты");
  ws.columns = EXCEL_COLUMNS.map(([key, header]) => ({ key, header, width: key === "summary" || key === "students" ? 50 : 22 }));
  ws.addRow({
    title: "Пример: Умная теплица", summary: "Датчики следят за влажностью и сами включают полив.", type: "Учебный проект",
    topics: "Экология и охрана природы, Сельское хозяйство и животноводство", audiences: "Фермеры", productKind: "Устройство (железо)",
    year: "2025–2026", status: "Завершён", keywords: "теплица, полив", technologies: "Arduino", masters: "master.a@lyceum.test",
    students: "Иванов Иван Иванович; 10М; 2028; Капитан; да",
  });
  ws.getRow(1).font = { bold: true };
  ws.getRow(2).alignment = { wrapText: true, vertical: "top" };
  return Buffer.from(await wb.xlsx.writeBuffer());
}
