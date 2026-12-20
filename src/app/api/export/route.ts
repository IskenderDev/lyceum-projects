import { NextResponse } from "next/server";
import { getViewer } from "@/lib/access";
import { loadExport } from "@/lib/exportData";
import { buildWord } from "@/lib/wordExport";
import { buildExcel } from "@/lib/excelExport";
import { launchBrowser, internalBaseUrl } from "@/lib/browser";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const maxDuration = 60;

function fileName(base: string, ext: string) {
  const safe = base.replace(/[\\/:*?"<>|\n\r]+/g, " ").trim().slice(0, 80) || "проекты";
  return `attachment; filename="export.${ext}"; filename*=UTF-8''${encodeURIComponent(`${safe}.${ext}`)}`;
}

export async function GET(req: Request) {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ error: "Нужно войти" }, { status: 401 });
  const url = new URL(req.url);
  const sp = url.searchParams;
  const format = sp.get("format") ?? "pdf";
  if (format === "xlsx" && viewer.role !== "ADMIN") return NextResponse.json({ error: "Выгрузка в Excel доступна только администратору" }, { status: 403 });

  const d = await loadExport(sp, viewer);
  const base = d.view === "cards" && d.projects.length === 1 ? d.projects[0].title : d.title;
  await prisma.auditLog.create({
    data: { entity: "export", entityId: format, field: d.showContacts ? "с контактами" : "без контактов", newValue: `${d.projects.length} проектов`, userId: viewer.id },
  });

  if (format === "docx") {
    const buf = await buildWord(d);
    return new NextResponse(new Uint8Array(buf), {
      headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "Content-Disposition": fileName(base, "docx") },
    });
  }
  if (format === "xlsx") {
    const buf = await buildExcel(d);
    return new NextResponse(new Uint8Array(buf), {
      headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": fileName(base, "xlsx") },
    });
  }

  // PDF: тот же вид для печати, что и в браузере, отрисованный Chromium на сервере.
  const printParams = new URLSearchParams(sp);
  printParams.delete("format");
  printParams.delete("autoprint");
  const browser = await launchBrowser();
  try {
    const ctx = await browser.newContext({ extraHTTPHeaders: { cookie: req.headers.get("cookie") ?? "" } });
    const page = await ctx.newPage();
    const resp = await page.goto(`${internalBaseUrl(req)}/print/selection?${printParams.toString()}`, { waitUntil: "networkidle", timeout: 30000 });
    if (!resp?.ok()) throw new Error(`print page ${resp?.status()}`);
    await page.emulateMedia({ media: "print" });
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    return new NextResponse(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": fileName(base, "pdf") } });
  } catch (e) {
    console.error("PDF export failed", e);
    return NextResponse.json({ error: "Не получилось сделать PDF. Попробуйте «Печать» и сохраните как PDF из браузера." }, { status: 500 });
  } finally {
    await browser.close();
  }
}
