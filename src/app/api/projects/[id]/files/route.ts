import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/db";
import { getViewer, canEditProject } from "@/lib/access";
import { putStored, maxFileMb } from "@/lib/storage";
import { logChanges } from "@/lib/audit";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await getViewer();
  if (!v) return NextResponse.json({ error: "Нужно войти" }, { status: 401 });
  if (!(await canEditProject(v, id))) return NextResponse.json({ error: "Нет прав" }, { status: 403 });
  const fd = await req.formData();
  const file = fd.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Файл не выбран" }, { status: 400 });
  const limit = maxFileMb();
  if (!limit) return NextResponse.json({ error: "Хранилище файлов не подключено. Добавьте ссылку на файл в карточку проекта." }, { status: 503 });
  if (file.size > limit * 1024 * 1024) return NextResponse.json({ error: `Файл больше ${limit} МБ` }, { status: 413 });
  const key = `projects/${id}/${randomUUID()}`;
  await putStored(key, Buffer.from(await file.arrayBuffer()), file.type || "application/octet-stream");
  await prisma.projectFile.create({ data: { projectId: id, key, name: file.name.slice(0, 200), size: file.size, mime: file.type || "application/octet-stream" } });
  await logChanges("project", id, { files: "" }, { files: file.name }, v.id);
  return NextResponse.json({ ok: true });
}
