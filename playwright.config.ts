import { defineConfig, devices, chromium } from "@playwright/test";
import fs from "fs";

/**
 * Два экземпляра приложения:
 *  - :3100 с ключом ИИ, запросы к Claude уходят в заглушку e2e/mock-ai.mjs (она же проверяет, что в ИИ не уходят ФИО и контакты);
 *  - :3101 без ключа (ИИ скрыт).
 * Перед запуском: npm run build. База пересоздаётся сидом в global-setup.
 */
const AI_PORT = 3100;
const NOAI_PORT = 3101;
const MOCK_PORT = 4010;
// Браузер для тестов и для выгрузки PDF внутри приложения: свой (E2E_CHROMIUM) или установленный Playwright.
const BROWSER = process.env.E2E_CHROMIUM || (fs.existsSync(chromium.executablePath()) ? chromium.executablePath() : "");
const PDF_ENV: Record<string, string> = BROWSER ? { CHROMIUM_PATH: process.env.CHROMIUM_PATH || BROWSER } : {};

export default defineConfig({
  testDir: "./e2e",
  testMatch: /.*\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: `http://127.0.0.1:${AI_PORT}`,
    locale: "ru-RU",
    timezoneId: "Asia/Bishkek",
    trace: "retain-on-failure",
    launchOptions: { executablePath: BROWSER || undefined, args: ["--no-sandbox"] },
    ...devices["Desktop Chrome"],
  },
  webServer: [
    { command: `node e2e/mock-ai.mjs ${MOCK_PORT}`, url: `http://127.0.0.1:${MOCK_PORT}/__health`, reuseExistingServer: false, timeout: 20_000 },
    {
      command: `npx next start -p ${AI_PORT}`,
      url: `http://127.0.0.1:${AI_PORT}/login`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { PORT: String(AI_PORT), ANTHROPIC_API_KEY: "test-key-not-real", ANTHROPIC_BASE_URL: `http://127.0.0.1:${MOCK_PORT}`, AI_TIMEOUT_MS: "5000", ...PDF_ENV },
    },
    {
      command: `npx next start -p ${NOAI_PORT}`,
      url: `http://127.0.0.1:${NOAI_PORT}/login`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { PORT: String(NOAI_PORT), ANTHROPIC_API_KEY: "", ...PDF_ENV },
    },
  ],
});
