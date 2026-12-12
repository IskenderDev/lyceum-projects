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

export function internalBaseUrl() {
  return process.env.INTERNAL_URL || `http://127.0.0.1:${process.env.PORT || 3000}`;
}
