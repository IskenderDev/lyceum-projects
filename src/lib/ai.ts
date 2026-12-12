import Anthropic from "@anthropic-ai/sdk";
import { prisma } from "@/lib/db";
import type { IndexRow } from "@/lib/search";

/** AI-функции включены, только если задан ключ. Без ключа переключатель и подсказки скрыты. */
export function aiEnabled() {
  return !!process.env.ANTHROPIC_API_KEY?.trim();
}

const MODEL = () => process.env.ANTHROPIC_MODEL || "claude-haiku-5-5";
const TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS || 7000);

function client() {
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: TIMEOUT_MS, maxRetries: 0 });
}

/**
 * Краткая карточка проекта для ИИ. Только название, описание и теги.
 * ФИО студентов и мастеров, контакты и любые другие персональные данные сюда не попадают.
 */
export type AiCard = { n: number; title: string; summary: string; tags: string[] };

export async function buildAiCards(rows: IndexRow[]): Promise<{ cards: AiCard[]; idByN: Map<number, string> }> {
  const projects = await prisma.project.findMany({
    where: { id: { in: rows.map((r) => r.id) } },
    select: {
      id: true, title: true, summary: true, type: true,
      topics: { select: { topic: { select: { name: true } } } },
      audiences: { select: { audience: { select: { name: true } } } },
      tags: { select: { tag: { select: { name: true } } } },
      productKind: { select: { name: true } },
      industry: { select: { name: true } },
    },
  });
  const idByN = new Map<number, string>();
  const cards = projects.map((p, i) => {
    idByN.set(i + 1, p.id);
    return {
      n: i + 1,
      title: p.title,
      summary: p.summary.slice(0, 600),
      tags: [
        ...p.topics.map((t) => t.topic.name),
        ...p.audiences.map((a) => `для: ${a.audience.name}`),
        ...p.tags.map((t) => t.tag.name),
        p.productKind.name,
        p.industry?.name ?? "",
      ].filter(Boolean),
    };
  });
  return { cards, idByN };
}

/** Поиск по смыслу. Возвращает null, если ИИ недоступен (тогда работает обычный поиск). */
export async function aiSearch(query: string, rows: IndexRow[]): Promise<{ id: string; reason: string }[] | null> {
  if (!aiEnabled()) return null;
  const { cards, idByN } = await buildAiCards(rows);
  try {
    const res = await client().messages.create({
      model: MODEL(),
      max_tokens: 1500,
      system:
        "Ты помогаешь сотрудникам лицея искать проекты студентов. Тебе дают запрос обычными словами и список кратких карточек проектов. " +
        "Выбери проекты, которые действительно подходят по смыслу, и для каждого одной короткой фразой на русском объясни, почему он подходит. " +
        "Не выдумывай проекты, используй только номера из списка. Если ничего не подходит, верни пустой список.",
      tools: [
        {
          name: "return_matches",
          description: "Вернуть подходящие проекты",
          input_schema: {
            type: "object",
            properties: {
              matches: {
                type: "array",
                items: {
                  type: "object",
                  properties: { n: { type: "integer" }, reason: { type: "string" } },
                  required: ["n", "reason"],
                },
              },
            },
            required: ["matches"],
          },
        },
      ],
      tool_choice: { type: "tool", name: "return_matches" },
      messages: [{ role: "user", content: `Запрос: ${query}\n\nПроекты:\n${JSON.stringify(cards)}` }],
    });
    const block = res.content.find((b) => b.type === "tool_use");
    if (!block || block.type !== "tool_use") return null;
    const matches = (block.input as { matches?: { n: number; reason: string }[] }).matches ?? [];
    return matches
      .filter((m) => idByN.has(m.n))
      .map((m) => ({ id: idByN.get(m.n)!, reason: String(m.reason).slice(0, 300) }));
  } catch (e) {
    console.warn("AI search failed:", (e as Error).message);
    return null;
  }
}

/** Подсказки при создании проекта: тематики, аудитория, ключевые слова по названию и описанию. */
export async function aiSuggest(input: { title: string; summary: string }) {
  if (!aiEnabled()) return null;
  const [topics, audiences, tags] = await Promise.all([
    prisma.topic.findMany({ orderBy: { sort: "asc" } }),
    prisma.audience.findMany({ orderBy: { sort: "asc" } }),
    prisma.tag.findMany({ where: { kind: "KEYWORD" }, take: 300, orderBy: { name: "asc" } }),
  ]);
  try {
    const res = await client().messages.create({
      model: MODEL(),
      max_tokens: 800,
      system:
        "Ты помогаешь мастеру лицея заполнить карточку проекта. По названию и описанию выбери подходящие тематики и аудиторию строго из данных списков " +
        "и предложи 3–6 ключевых слов на русском (по возможности из уже существующих).",
      tools: [
        {
          name: "suggest",
          description: "Предложить тематики, аудиторию и ключевые слова",
          input_schema: {
            type: "object",
            properties: {
              topics: { type: "array", items: { type: "string" } },
              audiences: { type: "array", items: { type: "string" } },
              keywords: { type: "array", items: { type: "string" } },
            },
            required: ["topics", "audiences", "keywords"],
          },
        },
      ],
      tool_choice: { type: "tool", name: "suggest" },
      messages: [
        {
          role: "user",
          content:
            `Название: ${input.title}\nОписание: ${input.summary}\n\nТематики: ${topics.map((t) => t.name).join("; ")}\n` +
            `Аудитория: ${audiences.map((a) => a.name).join("; ")}\nСуществующие ключевые слова: ${tags.map((t) => t.name).join(", ")}`,
        },
      ],
    });
    const block = res.content.find((b) => b.type === "tool_use");
    if (!block || block.type !== "tool_use") return null;
    const out = block.input as { topics?: string[]; audiences?: string[]; keywords?: string[] };
    const tByName = new Map(topics.map((t) => [t.name.toLowerCase(), t.id]));
    const aByName = new Map(audiences.map((a) => [a.name.toLowerCase(), a.id]));
    return {
      topicIds: (out.topics ?? []).map((n) => tByName.get(n.toLowerCase())).filter(Boolean) as string[],
      audienceIds: (out.audiences ?? []).map((n) => aByName.get(n.toLowerCase())).filter(Boolean) as string[],
      keywords: (out.keywords ?? []).map((k) => k.trim().toLowerCase()).filter(Boolean).slice(0, 8),
    };
  } catch (e) {
    console.warn("AI suggest failed:", (e as Error).message);
    return null;
  }
}
