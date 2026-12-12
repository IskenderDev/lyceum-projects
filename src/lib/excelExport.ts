import ExcelJS from "exceljs";
import type { ExportData } from "@/lib/exportData";
import { contactLine, eventLine, resultLine, mastersLine } from "@/lib/exportData";
import { projectTypeLabel, projectStatusLabel, studentRoleLabel, lyceumStatusLabel, afterStatusLabel } from "@/lib/labels";

export async function buildExcel(d: ExportData): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = d.lyceum;
  const ws = wb.addWorksheet("Проекты");
  ws.columns = [
    { header: "ID", key: "id", width: 28 },
    { header: "Название", key: "title", width: 36 },
    { header: "Описание", key: "summary", width: 60 },
    { header: "Тип", key: "type", width: 14 },
    { header: "Тематики", key: "topics", width: 30 },
    { header: "Для кого", key: "aud", width: 24 },
    { header: "Вид продукта", key: "kind", width: 20 },
    { header: "Отрасль", key: "ind", width: 16 },
    { header: "Технологии", key: "tech", width: 24 },
    { header: "Ключевые слова", key: "kw", width: 24 },
    { header: "Мероприятие", key: "event", width: 30 },
    { header: "Результат", key: "result", width: 24 },
    { header: "Учебный год", key: "year", width: 12 },
    { header: "Статус", key: "status", width: 16 },
    { header: "Мастера", key: "masters", width: 26 },
    { header: "Студенты", key: "students", width: 40 },
    { header: "Ссылки", key: "links", width: 30 },
    { header: "В архиве", key: "archived", width: 10 },
  ];
  for (const p of d.projects) {
    ws.addRow({
      id: p.id, title: p.title, summary: p.summary, type: projectTypeLabel[p.type], topics: p.topics.map((t) => t.name).join(", "),
      aud: p.audiences.map((a) => a.name).join(", "), kind: p.productKind.name, ind: p.industry?.name ?? "", tech: p.technologies.join(", "),
      kw: p.keywords.join(", "), event: eventLine(p), result: resultLine(p), year: p.year.label, status: projectStatusLabel[p.status],
      masters: mastersLine(p), students: p.students.map((s) => `${s.name} (${studentRoleLabel[s.role]})`).join("; "), links: p.links.join(" "),
      archived: p.archived ? "да" : "нет",
    });
  }
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];

  const st = wb.addWorksheet("Студенты");
  const cols: Partial<ExcelJS.Column>[] = [
    { header: "Проект", key: "project", width: 36 },
    { header: "ФИО", key: "name", width: 32 },
    { header: "Роль", key: "role", width: 16 },
    { header: "Группа", key: "group", width: 10 },
    { header: "Год выпуска", key: "grad", width: 12 },
    { header: "Статус в лицее", key: "ls", width: 16 },
    { header: "После лицея", key: "as", width: 28 },
  ];
  if (d.showContacts) cols.push({ header: "Контакты", key: "contacts", width: 40 });
  st.columns = cols;
  for (const p of d.projects)
    for (const s of p.students)
      st.addRow({
        project: p.title, name: s.name, role: studentRoleLabel[s.role], group: s.group, grad: s.gradYear, ls: lyceumStatusLabel[s.lyceumStatus],
        as: `${afterStatusLabel[s.afterStatus]}${s.afterPlace ? ` (${s.afterPlace})` : ""}`, contacts: d.showContacts ? contactLine(s) : undefined,
      });
  st.getRow(1).font = { bold: true };
  return Buffer.from(await wb.xlsx.writeBuffer());
}
