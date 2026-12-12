import { NextResponse } from "next/server";
import { getViewer } from "@/lib/access";
import { aiEnabled, aiSuggest } from "@/lib/ai";

/** ИИ предлагает тематики, аудиторию и ключевые слова по названию и описанию. ФИО и контакты сюда не передаются. */
export async function POST(req: Request) {
  const v = await getViewer();
  if (!v) return NextResponse.json({ error: "Нужно войти" }, { status: 401 });
  if (!aiEnabled()) return NextResponse.json({ error: "ИИ не настроен" }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as { title?: string; summary?: string };
  const res = await aiSuggest({ title: String(body.title ?? "").slice(0, 300), summary: String(body.summary ?? "").slice(0, 1000) });
  if (!res) return NextResponse.json({ error: "ИИ сейчас недоступен" }, { status: 503 });
  return NextResponse.json(res);
}
