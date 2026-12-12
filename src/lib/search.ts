import { prisma } from "@/lib/db";

/* ------------------------------------------------------------------ */
/* Параметры поиска из адреса страницы                                 */
/* ------------------------------------------------------------------ */

export type SearchParams = {
  q: string;
  ai: boolean;
  topic: string[];
  aud: string[];
  type: string[];
  kind: string[];
  ind: string[];
  yfrom?: number;
  yto?: number;
  event: string[];
  level: string[];
  result: string[];
  master: string[];
  st: string[];
  status: string[];
  archive: boolean;
  sort: "new" | "title" | "result";
  page: number;
  ids: string[];
};

export const MULTI_KEYS = ["topic", "aud", "type", "kind", "ind", "event", "level", "result", "master", "st", "status"] as const;
export type MultiKey = (typeof MULTI_KEYS)[number];

type Raw = Record<string, string | string[] | undefined> | URLSearchParams;

function getAll(sp: Raw, key: string): string[] {
  if (sp instanceof URLSearchParams) return sp.getAll(key).flatMap((v) => v.split(",")).filter(Boolean);
  const v = sp[key];
  if (v === undefined) return [];
  return (Array.isArray(v) ? v : [v]).flatMap((x) => x.split(",")).filter(Boolean);
}
function getOne(sp: Raw, key: string): string | undefined {
  return getAll(sp, key)[0];
}

export function parseSearchParams(sp: Raw): SearchParams {
  const num = (k: string) => {
    const v = Number(getOne(sp, k));
    return Number.isFinite(v) && v > 0 ? v : undefined;
  };
  const sort = getOne(sp, "sort");
  const out: SearchParams = {
    q: (getOne(sp, "q") ?? "").slice(0, 300),
    ai: getOne(sp, "ai") === "1",
    yfrom: num("yfrom"),
    yto: num("yto"),
    archive: getOne(sp, "archive") === "1",
    sort: sort === "title" || sort === "result" ? sort : "new",
    page: num("page") ?? 1,
    ids: getAll(sp, "ids"),
  } as SearchParams;
  for (const k of MULTI_KEYS) out[k] = getAll(sp, k);
  return out;
}

export function toQueryString(p: Partial<SearchParams>) {
  const u = new URLSearchParams();
  if (p.q) u.set("q", p.q);
  if (p.ai) u.set("ai", "1");
  for (const k of MULTI_KEYS) for (const v of p[k] ?? []) u.append(k, v);
  if (p.yfrom) u.set("yfrom", String(p.yfrom));
  if (p.yto) u.set("yto", String(p.yto));
  if (p.archive) u.set("archive", "1");
  if (p.sort && p.sort !== "new") u.set("sort", p.sort);
  if (p.page && p.page > 1) u.set("page", String(p.page));
  if (p.ids?.length) u.set("ids", p.ids.join(","));
  return u.toString();
}

/* ------------------------------------------------------------------ */
/* Словарь слов из базы — для исправления опечаток                    */
/* ------------------------------------------------------------------ */

let vocab: { words: string[]; at: number } | null = null;

export function invalidateVocabulary() {
  vocab = null;
}

async function getVocabulary(): Promise<string[]> {
  if (vocab && Date.now() - vocab.at < 60_000) return vocab.words;
  const rows = await prisma.$queryRawUnsafe<{ word: string }[]>(
    `SELECT word FROM ts_stat($q$SELECT to_tsvector('simple', "searchText") FROM "Project"$q$)
     UNION SELECT word FROM ts_stat($q$SELECT to_tsvector('simple', translate(name || ' ' || array_to_string(synonyms, ' '), 'ёЁ', 'еЕ')) FROM "Topic"$q$)`,
  );
  const words = rows.map((r) => r.word).filter((w) => /^[\p{L}\d-]{3,}$/u.test(w));
  vocab = { words, at: Date.now() };
  return words;
}

function levenshtein(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    let cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    for (let j = 0; j <= b.length; j++) prev[j] = cur[j];
  }
  return prev[b.length];
}

/** Похожие слова из базы для слова с опечаткой (1–2 буквы). */
function fuzzyCandidates(token: string, words: string[]): string[] {
  if (token.length < 4) return [];
  const max = token.length >= 6 ? 2 : 1;
  const scored: { w: string; d: number }[] = [];
  for (const w of words) {
    // сравниваем и со словом целиком, и с его началом такой же длины (окончания у слов разные)
    const d = Math.min(levenshtein(token, w, max), w.length > token.length ? levenshtein(token, w.slice(0, token.length), max) : max + 1);
    if (d <= max) scored.push({ w, d });
  }
  scored.sort((a, b) => a.d - b.d);
  return scored.slice(0, 6).map((s) => s.w);
}

/* ------------------------------------------------------------------ */
/* Полнотекстовый поиск                                               */
/* ------------------------------------------------------------------ */

function tokenize(q: string): string[] {
  return q
    .toLowerCase()
    .replace(/ё/g, "е")
    .split(/[^\p{L}\d-]+/u)
    .map((t) => t.replace(/^-+|-+$/g, ""))
    .filter((t) => t.length >= 2);
}

type Alt = { kind: "prefix"; word: string } | { kind: "phrase"; text: string };

/**
 * Ищет по словам. Каждое слово запроса раскрывается в варианты:
 * само слово (с учётом окончаний), исправления опечаток, синонимы подходящих тематик.
 * Между словами логика «И», внутри вариантов слова — «ИЛИ».
 * Возвращает id проектов в порядке релевантности.
 */
export async function textSearch(q: string): Promise<{ ids: string[]; corrected: string[] }> {
  const tokens = tokenize(q);
  if (!tokens.length) return { ids: [], corrected: [] };
  const words = await getVocabulary();
  const corrected: string[] = [];
  const params: string[] = [];
  const p = (v: string) => {
    params.push(v);
    return `$${params.length}`;
  };
  const tokenClauses: string[] = [];

  for (const token of tokens) {
    // Стоп-слова («для», «про») русский словарь выбрасывает — такие слова пропускаем.
    const lex = await prisma.$queryRawUnsafe<{ n: number }[]>(`SELECT numnode(plainto_tsquery('russian', $1))::int AS n`, token);
    if (!lex[0] || lex[0].n === 0) continue;

    const alts: Alt[] = [{ kind: "prefix", word: token }];
    const direct = words.some((w) => w.startsWith(token.slice(0, Math.max(3, token.length - 2))));
    let fuzzy: string[] = [];
    if (!direct) {
      fuzzy = fuzzyCandidates(token, words);
      for (const f of fuzzy) alts.push({ kind: "prefix", word: f });
      if (fuzzy.length) corrected.push(fuzzy[0]);
    }

    // Тематики, к которым относится слово (по названию или синониму) — добавляем все их синонимы.
    const probe = [token, ...fuzzy];
    const topics = await prisma.$queryRawUnsafe<{ name: string; synonyms: string[] }[]>(
      `SELECT name, synonyms FROM "Topic"
       WHERE ${probe.map((_, i) => `to_tsvector('russian', translate(name || ' ' || array_to_string(synonyms, ' '), 'ёЁ', 'еЕ')) @@ to_tsquery('russian', $${i + 1})`).join(" OR ")}`,
      ...probe.map(prefixQueryText),
    );
    for (const t of topics) {
      alts.push({ kind: "phrase", text: yo(t.name) });
      for (const s of t.synonyms) alts.push({ kind: "phrase", text: yo(s) });
    }

    const parts = alts.map((a) =>
      a.kind === "prefix" ? `to_tsquery('russian', ${p(prefixQueryText(a.word))})` : `phraseto_tsquery('russian', ${p(a.text)})`,
    );
    tokenClauses.push(`(${parts.join(" || ")})`);
  }
  if (!tokenClauses.length) return { ids: [], corrected };

  const query = tokenClauses.join(" && ");
  const rows = await prisma.$queryRawUnsafe<{ id: string }[]>(
    `SELECT id FROM "Project", (SELECT ${query} AS tq) q
     WHERE "searchTsv" @@ q.tq
     ORDER BY ts_rank("searchTsv", q.tq) DESC, "createdAt" DESC`,
    ...params,
  );
  return { ids: rows.map((r) => r.id), corrected };
}

const yo = (s: string) => s.replace(/ё/g, "е").replace(/Ё/g, "Е");

/** Слово → безопасный текст для to_tsquery с поиском по началу слова. */
function prefixQueryText(word: string) {
  const clean = word.replace(/[^\p{L}\d]/gu, "");
  return clean ? `${clean}:*` : "";
}

/* ------------------------------------------------------------------ */
/* Фильтры и счётчики                                                 */
/* ------------------------------------------------------------------ */

export type IndexRow = {
  id: string;
  title: string;
  type: string;
  productKindId: string;
  industryId: string | null;
  startYear: number;
  eventId: string | null;
  eventLevel: string | null;
  resultKind: string | null;
  status: string;
  createdAt: Date;
  archived: boolean;
  topicIds: string[];
  audienceIds: string[];
  masterIds: string[];
  studentLyceum: string[];
  studentAfter: string[];
};

export async function loadIndex(): Promise<IndexRow[]> {
  return prisma.$queryRawUnsafe<IndexRow[]>(`
    SELECT p.id, p.title, p.type::text AS "type", p."productKindId", p."industryId", y."startYear",
           p."eventId", e.level::text AS "eventLevel", p."resultKind"::text AS "resultKind", p.status::text AS status,
           p."createdAt", (p."archivedAt" IS NOT NULL) AS archived,
           COALESCE((SELECT array_agg("topicId") FROM "ProjectTopic" WHERE "projectId" = p.id), '{}') AS "topicIds",
           COALESCE((SELECT array_agg("audienceId") FROM "ProjectAudience" WHERE "projectId" = p.id), '{}') AS "audienceIds",
           COALESCE((SELECT array_agg("userId") FROM "ProjectMaster" WHERE "projectId" = p.id), '{}') AS "masterIds",
           COALESCE((SELECT array_agg(s."lyceumStatus"::text) FROM "ProjectStudent" ps JOIN "Student" s ON s.id = ps."studentId" WHERE ps."projectId" = p.id), '{}') AS "studentLyceum",
           COALESCE((SELECT array_agg(s."afterStatus"::text) FROM "ProjectStudent" ps JOIN "Student" s ON s.id = ps."studentId" WHERE ps."projectId" = p.id), '{}') AS "studentAfter"
    FROM "Project" p JOIN "AcademicYear" y ON y.id = p."yearId"
    LEFT JOIN "Event" e ON e.id = p."eventId"`);
}

function studentFilterMatch(row: IndexRow, key: string) {
  switch (key) {
    case "GRADUATE":
      return row.studentLyceum.includes("GRADUATE");
    case "STUDYING":
      return row.studentLyceum.includes("STUDYING");
    case "WORK":
      return row.studentAfter.includes("WORK_IN_FIELD") || row.studentAfter.includes("WORK_OTHER");
    default:
      return row.studentAfter.includes(key);
  }
}

/** Значения строки для каждого фильтра-галочки. */
function facetValues(row: IndexRow, key: MultiKey): string[] {
  switch (key) {
    case "topic": return row.topicIds;
    case "aud": return row.audienceIds;
    case "type": return [row.type];
    case "kind": return [row.productKindId];
    case "ind": return row.industryId ? [row.industryId] : [];
    case "event": return row.eventId ? [row.eventId] : [];
    case "level": return row.eventLevel ? [row.eventLevel] : [];
    case "result": return row.resultKind ? [row.resultKind] : [];
    case "master": return row.masterIds;
    case "status": return [row.status];
    case "st": return ["GRADUATE", "STUDYING", "UNIVERSITY", "COLLEGE", "WORK", "OWN_BUSINESS", "ABROAD"].filter((k) => studentFilterMatch(row, k));
  }
}

function passes(row: IndexRow, p: SearchParams, skip?: MultiKey | "year") {
  if (!p.ids.length && row.archived !== p.archive) return false;
  if (skip !== "year") {
    if (p.yfrom && row.startYear < p.yfrom) return false;
    if (p.yto && row.startYear > p.yto) return false;
  }
  for (const k of MULTI_KEYS) {
    if (k === skip) continue;
    const selected = p[k];
    if (!selected.length) continue;
    const vals = facetValues(row, k);
    // внутри одного фильтра — «ИЛИ», между фильтрами — «И»
    if (!selected.some((s) => vals.includes(s))) return false;
  }
  return true;
}

export type Facets = Record<MultiKey | "year", Record<string, number>>;

export type SearchOutcome = {
  ids: string[];
  total: number;
  facets: Facets;
  reasons: Record<string, string>;
  aiUsed: boolean;
  aiFailed: boolean;
  corrected: string[];
};

export async function runSearch(
  p: SearchParams,
  opts: { aiSearch?: (q: string, candidates: IndexRow[]) => Promise<{ id: string; reason: string }[] | null> } = {},
): Promise<SearchOutcome> {
  const index = await loadIndex();
  let pool = index;
  let order: string[] | null = null;
  let reasons: Record<string, string> = {};
  let aiUsed = false;
  let aiFailed = false;
  let corrected: string[] = [];

  if (p.q.trim()) {
    if (p.ai && opts.aiSearch) {
      const res = await opts.aiSearch(p.q, index.filter((r) => r.archived === p.archive)).catch(() => null);
      if (res) {
        aiUsed = true;
        order = res.map((r) => r.id);
        reasons = Object.fromEntries(res.map((r) => [r.id, r.reason]));
      } else {
        aiFailed = true; // ИИ недоступен — молча переходим на обычный поиск
      }
    }
    if (!order) {
      const t = await textSearch(p.q);
      order = t.ids;
      corrected = t.corrected;
    }
    const set = new Set(order);
    pool = index.filter((r) => set.has(r.id));
  }
  if (p.ids.length) {
    const set = new Set(p.ids);
    pool = pool.filter((r) => set.has(r.id));
  }

  const matched = pool.filter((r) => passes(r, p));

  // Счётчики: для каждого фильтра считаем с учётом всех остальных фильтров, кроме него самого.
  const facets = {} as Facets;
  for (const k of MULTI_KEYS) {
    const counts: Record<string, number> = {};
    for (const r of pool) if (passes(r, p, k)) for (const v of new Set(facetValues(r, k))) counts[v] = (counts[v] ?? 0) + 1;
    facets[k] = counts;
  }
  const yc: Record<string, number> = {};
  for (const r of pool) if (passes(r, p, "year")) yc[r.startYear] = (yc[r.startYear] ?? 0) + 1;
  facets.year = yc;

  const rank = order ? new Map(order.map((id, i) => [id, i])) : null;
  const resultRank: Record<string, number> = { WINNER_1: 1, WINNER_2: 2, WINNER_3: 3, DEPLOYED: 4, FINALIST: 5, DEFENDED: 6, PARTICIPANT: 7 };
  matched.sort((a, b) => {
    if (p.sort === "title") return a.title.localeCompare(b.title, "ru");
    if (p.sort === "result") return (resultRank[a.resultKind ?? ""] ?? 99) - (resultRank[b.resultKind ?? ""] ?? 99) || b.createdAt.getTime() - a.createdAt.getTime();
    if (rank && p.q.trim() && p.sort === "new" && aiUsed) return (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0);
    return b.startYear - a.startYear || b.createdAt.getTime() - a.createdAt.getTime();
  });

  return { ids: matched.map((r) => r.id), total: matched.length, facets, reasons, aiUsed, aiFailed, corrected };
}
