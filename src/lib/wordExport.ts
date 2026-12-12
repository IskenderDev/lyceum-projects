import {
  AlignmentType, BorderStyle, Document, Footer, Packer, PageOrientation, Paragraph, ShadingType, Table, TableCell, TableRow,
  TextRun, WidthType, TableLayoutType, type ISectionOptions,
} from "docx";
import type { ExportData } from "@/lib/exportData";
import { cardFields, contactLine, mastersLine, studentRole, subtitleLine, tableColumns, tableRow } from "@/lib/exportData";
import type { FullProject } from "@/lib/projects";

const FONT = "Times New Roman";
const border = { style: BorderStyle.SINGLE, size: 4, color: "555555" };
const borders = { top: border, bottom: border, left: border, right: border };

const text = (t: string, opts: { bold?: boolean; size?: number; color?: string } = {}) =>
  t.split("\n").map((line, i) => new TextRun({ text: line, break: i ? 1 : 0, font: FONT, size: opts.size ?? 22, bold: opts.bold, color: opts.color }));

const para = (t: string, opts: { bold?: boolean; size?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; after?: number; before?: number; color?: string } = {}) =>
  new Paragraph({ children: text(t, opts), alignment: opts.align, spacing: { after: opts.after ?? 80, before: opts.before ?? 0 } });

const cell = (t: string, opts: { bold?: boolean; shade?: boolean; width?: number; span?: number; size?: number } = {}) =>
  new TableCell({
    children: [new Paragraph({ children: text(t, { bold: opts.bold, size: opts.size ?? 20 }) })],
    borders,
    columnSpan: opts.span,
    width: opts.width ? { size: opts.width, type: WidthType.DXA } : undefined,
    shading: opts.shade ? { type: ShadingType.CLEAR, color: "auto", fill: "EEEEEE" } : undefined,
    margins: { top: 40, bottom: 40, left: 80, right: 80 },
  });

const A4 = { width: 11906, height: 16838 };

function cardChildren(p: FullProject, d: ExportData) {
  const head = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, insideHorizontal: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, insideVertical: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, bottom: { style: BorderStyle.SINGLE, size: 12, color: "000000" } },
    rows: [
      new TableRow({
        children: [d.lyceum, "Карточка проекта", d.date].map(
          (t, i) => new TableCell({ children: [new Paragraph({ children: text(t, { size: 19 }), alignment: i === 0 ? AlignmentType.LEFT : i === 1 ? AlignmentType.CENTER : AlignmentType.RIGHT })] }),
        ),
      }),
    ],
  });
  const fields = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    columnWidths: [2400, 7300],
    rows: cardFields(p).map(([k, v]) => new TableRow({ cantSplit: true, children: [cell(k, { width: 2400 }), cell(v, { width: 7300 })] })),
  });
  const children: (Paragraph | Table)[] = [
    head,
    para(p.title, { bold: true, size: 40, before: 160, after: 60 }),
    para(subtitleLine(p), { size: 22, after: 120, color: "333333" }),
    fields,
    para("Описание", { bold: true, size: 24, before: 160, after: 40 }),
    para(p.summary, { align: AlignmentType.JUSTIFIED }),
  ];
  if (p.students.length) {
    const cols = ["ФИО", "Роль", "Группа, выпуск", ...(d.showContacts ? ["Контакты"] : [])];
    children.push(
      para("Студенты", { bold: true, size: 24, before: 160, after: 40 }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({ tableHeader: true, cantSplit: true, children: cols.map((c) => cell(c, { bold: true, shade: true })) }),
          ...p.students.map(
            (s) =>
              new TableRow({
                cantSplit: true,
                children: [s.name, studentRole(s), `${s.group}, ${s.gradYear}`, ...(d.showContacts ? [contactLine(s) || "—"] : [])].map((t) => cell(t)),
              }),
          ),
        ],
      }),
    );
  }
  children.push(para(`Мастер: ____________________ / ${mastersLine(p)}`, { before: 480 }));
  return children;
}

export async function buildWord(d: ExportData): Promise<Buffer> {
  const sections: ISectionOptions[] = [];
  if (d.view === "cards") {
    d.projects.forEach((p) => {
      sections.push({
        properties: { page: { size: { ...A4, orientation: PageOrientation.PORTRAIT }, margin: { top: 680, bottom: 680, left: 800, right: 800 } } },
        children: cardChildren(p, d),
      });
    });
    if (!sections.length) sections.push({ children: [para("Проектов не найдено.")] });
  } else {
    const cols = tableColumns(d.showContacts);
    // Ширины колонок в twips для альбомного A4 (ширина печати около 15400).
    const base = [500, 2800, 1300, 2000, 1100, 2600, 2600, 1700];
    const widths = d.showContacts ? [450, 2300, 1100, 1700, 1000, 2200, 2200, 1500, 2550] : base;
    let n = 0;
    const rows: TableRow[] = [new TableRow({ tableHeader: true, cantSplit: true, children: cols.map((c, i) => cell(c, { bold: true, shade: true, width: widths[i], size: 18 })) })];
    for (const g of d.groups) {
      if (g.name) rows.push(new TableRow({ cantSplit: true, children: [cell(`${g.name} (${g.projects.length})`, { bold: true, shade: true, span: cols.length, size: 19 })] }));
      for (const p of g.projects) rows.push(new TableRow({ cantSplit: true, children: tableRow(p, ++n, d.showContacts).map((t, i) => cell(t, { width: widths[i], size: 18 })) }));
    }
    sections.push({
      properties: {
        page: {
          // В docx для альбомной ориентации ширина и высота меняются местами.
          size: { width: A4.height, height: A4.width, orientation: PageOrientation.LANDSCAPE },
          margin: { top: 570, bottom: 570, left: 570, right: 570 },
        },
      },
      footers: { default: new Footer({ children: [para(`${d.lyceum} · ${d.date}`, { size: 16, align: AlignmentType.RIGHT })] }) },
      children: [
        para(d.lyceum, { size: 19, after: 20 }),
        para(d.title, { bold: true, size: 30, after: 40 }),
        para(`${d.date} · всего проектов: ${d.projects.length}`, { size: 20, after: 120 }),
        new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, layout: TableLayoutType.FIXED, columnWidths: widths, rows }),
      ],
    });
  }
  const doc = new Document({
    creator: d.lyceum,
    title: d.view === "cards" && d.projects.length === 1 ? d.projects[0].title : d.title,
    styles: { default: { document: { run: { font: FONT, size: 22 } } } },
    sections,
  });
  return Packer.toBuffer(doc);
}
