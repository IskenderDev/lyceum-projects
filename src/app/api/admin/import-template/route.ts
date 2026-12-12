import { NextResponse } from "next/server";
import { getViewer } from "@/lib/access";
import { excelTemplate } from "@/lib/importer";

export async function GET() {
  const v = await getViewer();
  if (!v || v.role !== "ADMIN") return NextResponse.json({ error: "Только для администратора" }, { status: 403 });
  return new NextResponse(new Uint8Array(await excelTemplate()), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="import.xlsx"; filename*=UTF-8''${encodeURIComponent("Шаблон импорта.xlsx")}`,
    },
  });
}
