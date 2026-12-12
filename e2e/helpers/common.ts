import { expect, type Page, type APIRequestContext } from "@playwright/test";
import JSZip from "jszip";

export const NOAI = "http://127.0.0.1:3101";
export const MOCK = "http://127.0.0.1:4010";

export const ACCOUNTS = {
  admin: { email: process.env.SEED_ADMIN_EMAIL || "admin@lyceum.test", password: process.env.SEED_ADMIN_PASSWORD || "Admin123!" },
  masterA: { email: process.env.SEED_MASTER_A_EMAIL || "master.a@lyceum.test", password: process.env.SEED_MASTER_A_PASSWORD || "MasterA123!" },
  masterB: { email: process.env.SEED_MASTER_B_EMAIL || "master.b@lyceum.test", password: process.env.SEED_MASTER_B_PASSWORD || "MasterB123!" },
};

export async function login(page: Page, who: keyof typeof ACCOUNTS, base = "") {
  await page.goto(`${base}/login`);
  await page.fill('input[name="email"]', ACCOUNTS[who].email);
  await page.fill('input[name="password"]', ACCOUNTS[who].password);
  await page.click('button[type="submit"]');
  await expect(page.getByTestId("current-user")).toBeVisible();
}

export async function search(page: Page, q: string) {
  await page.getByTestId("search-input").fill(q);
  await page.getByTestId("search-submit").click();
  await page.waitForURL((u) => u.searchParams.get("q") === q);
  await expect(page.getByTestId("total")).toBeVisible();
}

export async function titles(page: Page) {
  return (await page.getByTestId("project-title").allTextContents()).map((t) => t.trim());
}

export async function openProject(page: Page, title: string) {
  await page.goto("/");
  await search(page, title);
  let link = page.getByTestId("project-title").filter({ hasText: title }).first();
  if ((await link.count()) === 0) {
    await page.goto(`/?archive=1&q=${encodeURIComponent(title)}`);
    link = page.getByTestId("project-title").filter({ hasText: title }).first();
  }
  await link.click();
  await expect(page.getByTestId("project-heading")).toHaveText(title);
  return page.url().split("/").pop()!.split("?")[0];
}

export async function getBuffer(req: APIRequestContext, url: string) {
  const r = await req.get(url);
  expect(r.status(), `GET ${url}`).toBe(200);
  return { buf: await r.body(), headers: r.headers() };
}

/* ---- PDF ---- */
export type PdfInfo = { pages: { width: number; height: number; text: string }[] };

export async function readPdf(buf: Buffer): Promise<PdfInfo> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), useSystemFonts: true }).promise;
  const pages: PdfInfo["pages"] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i);
    const vp = p.getViewport({ scale: 1 });
    const tc = await p.getTextContent();
    // Собираем строки по координате y, чтобы слова строки шли подряд.
    const items = (tc.items as { str: string; transform: number[] }[]).filter((x) => "str" in x);
    const lines = new Map<number, { x: number; s: string }[]>();
    for (const it of items) {
      const y = Math.round(it.transform[5]);
      if (!lines.has(y)) lines.set(y, []);
      lines.get(y)!.push({ x: it.transform[4], s: it.str });
    }
    const text = [...lines.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([, l]) => l.sort((a, b) => a.x - b.x).map((x) => x.s).join(" "))
      .join("\n");
    pages.push({ width: vp.width, height: vp.height, text });
  }
  return { pages };
}

/* ---- Word ---- */
export async function readDocx(buf: Buffer) {
  const zip = await JSZip.loadAsync(buf);
  const xml = await zip.file("word/document.xml")!.async("string");
  const text = [...xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)]
    .map((m) => [...m[0].matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((t) => t[1]).join(""))
    .join("\n")
    .replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&apos;/g, "'");
  const settings = (await zip.file("word/settings.xml")?.async("string")) ?? "";
  return { xml, text, settings, files: Object.keys(zip.files) };
}

export const norm = (s: string) => s.replace(/\s+/g, " ").trim();
