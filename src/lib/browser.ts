import type { Browser } from "playwright-core";

/**
 * Запуск Chromium для серверной генерации PDF.
 * CHROMIUM_PATH — путь к установленному Chromium (Docker, свой сервер).
 * Если не задан, берётся Chromium из пакета @sparticuz/chromium (подходит для Vercel).
 */
export async function launchBrowser(): Promise<Browser> {
  const { chromium } = await import("playwright-core");
  if (process.env.CHROMIUM_PATH) {
    return chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox", "--font-render-hinting=none"] });
  }
  const sparticuz = (await import("@sparticuz/chromium")).default;
  return chromium.launch({ executablePath: await sparticuz.executablePath(), args: sparticuz.args, headless: true });
}

/**
 * Адрес, по которому Chromium открывает страницу печати.
 * На Vercel локального порта нет, поэтому берём адрес, на который пришёл запрос.
 */
export function internalBaseUrl(req: Request) {
  if (process.env.INTERNAL_URL) return process.env.INTERNAL_URL;
  if (process.env.VERCEL) return new URL(req.url).origin;
  return `http://127.0.0.1:${process.env.PORT || 3000}`;
}
