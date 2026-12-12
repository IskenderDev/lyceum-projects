import { NextResponse } from "next/server";
import { getViewer } from "@/lib/access";
import { importProjects, parseExcel, type ImportProject } from "@/lib/importer";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: Request) {
  const v = await getViewer();
  if (!v || v.role !== "ADMIN") return NextResponse.json({ error: "Только для администратора" }, { status: 403 });
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Выберите файл" }, { status: 400 });
  let items: ImportProject[];
  try {
    if (/\.xlsx$/i.test(file.name)) items = await parseExcel(await file.arrayBuffer());
    else {
      const json = JSON.parse(await file.text());
      items = Array.isArray(json) ? json : json.projects;
      if (!Array.isArray(items)) throw new Error("нет списка projects");
    }
  } catch (e) {
    return NextResponse.json({ error: `Файл не получилось прочитать: ${(e as Error).message}. Проверьте формат по образцу.` }, { status: 400 });
  }
  if (items.length > 5000) return NextResponse.json({ error: "За один раз можно загрузить до 5000 проектов." }, { status: 400 });
  const report = await importProjects(items, v.id);
  return NextResponse.json(report);
}
