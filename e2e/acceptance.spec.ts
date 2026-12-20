import { test, expect, type Response } from "@playwright/test";
import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { login, search, titles, openProject, getBuffer, readPdf, readDocx, norm, NOAI, MOCK } from "./helpers/common";

// Контакты студентов проекта «АгроРацион» (мастер А) из сида.
const EMIR_CONTACTS = ["111 201", "emir.sadykov@example.kg", "@emir_sad"];
const AIDA_CONTACTS = ["111 202", "aida.zh@example.kg", "@aida_zh"];
const ALL_PHONES = /\+996 700 111 2\d\d/;



test("Сценарий 1: «корм» находит проект, где «кормов для скота» есть только в описании", async ({ page }) => {
  await login(page, "masterA");
  await search(page, "корм");
  const t = await titles(page);
  expect(t).toContain("АгроРацион: помощник животновода");
  expect("АгроРацион: помощник животновода".toLowerCase()).not.toContain("корм");
});

test("Сценарий 2: «инклюзия» находит проект с тематикой и проект про слабовидящих без этой тематики", async ({ page }) => {
  await login(page, "masterA");
  await search(page, "инклюзия");
  const t = await titles(page);
  expect(t).toContain("Говорящий навигатор по лицею"); // тематика «Инклюзия и доступная среда»
  expect(t).toContain("Аудиоучебник по истории"); // «слабовидящих» в описании, тематики инклюзии нет
});

test("Сценарий 3: опечатка «экалогия» находит экологические проекты", async ({ page }) => {
  await login(page, "masterA");
  await search(page, "экалогия");
  const t = await titles(page);
  for (const title of ["Чистый двор", "ЭкоКвест для школьников", "Воздух Бишкека", "Зелёные баллы"]) expect(t).toContain(title);
  await expect(page.getByTestId("corrected")).toContainText("экология");
});

test("Сценарий 4: ИИ «что-нибудь для фермеров» даёт агропроекты с объяснением; без ключа переключателя нет, а обычный поиск работает", async ({ page, browser }) => {
  await page.request.get(`${MOCK}/__reset`);
  await login(page, "masterA");
  await page.getByTestId("ai-toggle").click();
  await page.waitForURL(/ai=1/);
  await search(page, "что-нибудь для фермеров");
  const cards = page.getByTestId("project-card");
  const n = await cards.count();
  expect(n).toBeGreaterThanOrEqual(4);
  const t = await titles(page);
  for (const title of ["АгроРацион: помощник животновода", "Умное пастбище", "Теплица под контролем", "Ветеринар онлайн"]) expect(t).toContain(title);
  for (let i = 0; i < n; i++) await expect(cards.nth(i).getByTestId("ai-reason")).toContainText("Почему подходит:");
  await expect(page.getByTestId("ai-fallback")).toHaveCount(0);

  // Если ИИ не ответил, тихо работает обычный поиск и видна плашка.
  await search(page, "корм");
  await expect(page.getByTestId("ai-fallback")).toBeVisible();
  expect(await titles(page)).toContain("АгроРацион: помощник животновода");

  // Подсказки ИИ при создании проекта.
  await page.goto("/projects/new");
  await page.getByTestId("f-title").fill("Корма для овец");
  await page.getByTestId("f-summary").fill("Расчёт кормов для овец на зиму.");
  await page.getByTestId("step-2").click();
  await page.getByTestId("ai-suggest").click();
  await expect(page.getByTestId("ai-suggestions")).toContainText("Сельское хозяйство и животноводство");

  // В ИИ не ушли ФИО и контакты.
  const st = await (await page.request.get(`${MOCK}/__state`)).json();
  expect(st.requests).toBeGreaterThanOrEqual(3);
  expect(st.violations, "в запросах к ИИ нашлись персональные данные").toEqual([]);

  // Второй экземпляр приложения без ключа.
  const ctx = await browser.newContext();
  const p2 = await ctx.newPage();
  await login(p2, "masterA", NOAI);
  await expect(p2.getByTestId("ai-toggle")).toHaveCount(0);
  await p2.getByTestId("search-input").fill("фермер");
  await p2.getByTestId("search-submit").click();
  await p2.waitForURL(/q=/);
  const t2 = (await p2.getByTestId("project-title").allTextContents()).map((x) => x.trim());
  expect(t2).toContain("Умное пастбище");
  // Даже если в адресе ai=1, без ключа ИИ не включается.
  await p2.goto(`${NOAI}/?ai=1&q=${encodeURIComponent("что-нибудь для фермеров")}`);
  await expect(p2.getByTestId("ai-reason")).toHaveCount(0);
  await ctx.close();
});

test("Сценарий 5: Экология + Хакатон + 2025–2026 дают пересечение, счётчики обновляются", async ({ page }) => {
  await login(page, "masterA");
  // «Тип проекта» живёт в шторке «Все фильтры», «Тематика» и год в кнопках над результатами.
  await page.getByTestId("more-filters").click();
  const before = Number(await page.getByTestId("count-type-Хакатон").textContent());
  await page.keyboard.press("Escape");
  await page.getByTestId("facet-btn-topic").click();
  await page.getByTestId("opt-topic-Экология и охрана природы").click();
  await page.waitForURL(/topic=/);
  await page.keyboard.press("Escape");
  await page.getByTestId("more-filters").click();
  const afterTopic = Number(await page.getByTestId("count-type-Хакатон").textContent());
  expect(afterTopic).toBeLessThan(before);
  expect(afterTopic).toBe(3); // Чистый двор, ЭкоКвест, Воздух Бишкека
  await page.getByTestId("opt-type-Хакатон").click();
  await page.waitForURL(/type=/);
  await page.keyboard.press("Escape");
  // Один клик по году выбирает ровно этот учебный год.
  await page.getByTestId("facet-btn-year").click();
  await page.getByTestId("year-2025").click();
  await page.waitForURL(/yfrom=2025.*yto=2025/);
  await page.keyboard.press("Escape");
  const t = await titles(page);
  expect(t.sort()).toEqual(["Чистый двор", "ЭкоКвест для школьников"].sort());
  await expect(page.getByTestId("total")).toContainText("2");
  // Счётчики других фасетов посчитаны с учётом выбранных фильтров.
  await expect(page.getByTestId("count-topic-Экология и охрана природы")).toHaveText("2");
  await expect(page.getByTestId("count-topic-Образование")).toHaveText("1");
  expect(await page.getByTestId("filter-chip").count()).toBe(3);
  await page.getByTestId("reset-all").click();
  await expect(page.getByTestId("filter-chip")).toHaveCount(0);
});

test("Сценарий 6: ссылка с фильтрами у другого мастера показывает тот же список, подборка открывается в один клик", async ({ page, browser }) => {
  await login(page, "masterA");
  await page.getByTestId("facet-btn-topic").click();
  await page.getByTestId("opt-topic-Сельское хозяйство и животноводство").click();
  await page.waitForURL(/topic=/);
  await page.getByTestId("facet-btn-aud").click();
  await page.getByTestId("opt-aud-Фермеры").click();
  await page.waitForURL(/aud=/);
  await page.keyboard.press("Escape");
  const url = page.url();
  const listA = (await titles(page)).sort();
  expect(listA.length).toBeGreaterThan(1);
  await page.getByTestId("open-save-selection").click();
  await page.getByTestId("selection-name").fill("Для министерства: фермеры");
  await page.getByTestId("save-selection").click();
  await expect(page.getByTestId("save-msg")).toHaveText("Подборка сохранена");

  const ctx = await browser.newContext();
  const b = await ctx.newPage();
  await login(b, "masterB");
  await b.goto(url);
  expect((await titles(b)).sort()).toEqual(listA);
  await b.goto("/");
  await b.getByTestId("saved-selection-link").filter({ hasText: "Для министерства: фермеры" }).click();
  await b.waitForURL(/topic=/);
  expect((await titles(b)).sort()).toEqual(listA);
  await ctx.close();
});

test("Сценарий 7: мастер А создаёт проект с двумя студентами, один выбран из подсказки, дубля нет", async ({ page }) => {
  await login(page, "masterA");
  await page.goto("/students?q=Садыков Эмир");
  await expect(page.getByTestId("student-row")).toHaveCount(1);

  await page.goto("/projects/new");
  await page.getByTestId("f-title").fill("Электронный дневник наблюдений");
  await page.getByTestId("f-summary").fill("Школьники записывают наблюдения за погодой и растениями, а учитель видит сводку класса.");
  await page.getByTestId("f-type").selectOption("STUDY");
  await page.getByTestId("f-kind").selectOption({ label: "Сайт" });
  await page.getByTestId("f-year").selectOption({ label: "2026–2027" });
  await page.getByTestId("f-status").selectOption("IN_PROGRESS");
  await page.getByTestId("next-step").click();
  await page.getByTestId("f-topic-Образование").check();
  await page.getByTestId("f-aud-Школьники").check();
  await page.getByTestId("next-step").click();

  // Существующий студент из подсказки.
  await page.getByTestId("student-search").fill("Садык");
  await page.getByTestId("student-suggestion").filter({ hasText: "Садыков Эмир Маратович" }).click();
  // Новый студент.
  await page.getByTestId("student-search").fill("Новикова Алина");
  await page.getByTestId("student-create-new").click();
  await page.getByTestId("ns-group").fill("9М-1");
  await page.getByTestId("ns-gradYear").fill("2029");
  await page.getByTestId("ns-phone").fill("+996 555 000 001");
  // Без согласия сохранить нельзя: ошибка показывается у поля.
  await page.getByTestId("save-project").click();
  await expect(page.getByTestId("err-students.1.consent")).toBeVisible();
  await page.getByTestId("ns-consent").check();
  await page.getByTestId("save-project").click();
  await page.waitForURL(/\/projects\/[^/]+$/);
  await expect(page.getByTestId("project-heading")).toHaveText("Электронный дневник наблюдений");
  const rows = page.getByTestId("students-table").locator("tbody tr");
  await expect(rows).toHaveCount(2);
  await expect(page.getByTestId("students-table")).toContainText("Садыков Эмир Маратович");
  await expect(page.getByTestId("students-table")).toContainText("Новикова Алина");

  await page.goto("/students?q=Садыков Эмир");
  await expect(page.getByTestId("student-row")).toHaveCount(1);
  await page.goto("/students?q=Новикова");
  await expect(page.getByTestId("student-row")).toHaveCount(1);
});

test("Сценарий 8: мастер Б видит проект А, но не контакты (интерфейс, ответы сервера, выгрузки) и не может изменить", async ({ page, browser }) => {
  // Для сравнения: мастер А свои контакты видит.
  const ctxA = await browser.newContext();
  const a = await ctxA.newPage();
  await login(a, "masterA");
  await openProject(a, "АгроРацион: помощник животновода");
  await expect(a.getByTestId("students-table")).toContainText("+996 700 111 201");
  await ctxA.close();

  const bodies: string[] = [];
  page.on("response", async (r: Response) => {
    try {
      const ct = r.headers()["content-type"] ?? "";
      if (/text|json|javascript|x-component/.test(ct)) bodies.push(await r.text());
    } catch {
      /* тело недоступно для редиректов */
    }
  });
  await login(page, "masterB");
  const id = await openProject(page, "АгроРацион: помощник животновода");
  await expect(page.getByTestId("students-table")).toContainText("Садыков Эмир Маратович");
  await expect(page.getByTestId("student-contacts").first()).toContainText("Скрыты");
  await expect(page.getByTestId("edit-project")).toHaveCount(0);
  await expect(page.getByTestId("archive-project")).toHaveCount(0);

  // Карточка студента и список студентов тоже без контактов.
  await page.goto("/students?q=Садыков");
  await page.getByRole("link", { name: "Садыков Эмир Маратович" }).click();
  await expect(page.getByTestId("student-contacts")).toContainText("скрыты");
  await page.request.get(`/api/students/search?q=${encodeURIComponent("Садыков")}`).then(async (r) => bodies.push(await r.text()));

  // Прямой заход на страницу изменения.
  await page.goto(`/projects/${id}/edit`);
  await expect(page.getByText("Нет доступа")).toBeVisible();

  // Выгрузки с галочкой «контакты»: чужих контактов там всё равно нет.
  const docx = await getBuffer(page.request, `/api/export?ids=${id}&view=cards&contacts=1&format=docx`);
  const pdf = await getBuffer(page.request, `/api/export?ids=${id}&view=cards&contacts=1&format=pdf`);
  const table = await getBuffer(page.request, `/api/export?ids=${id}&view=table&contacts=1&format=docx`);
  const docText = (await readDocx(docx.buf)).text + (await readDocx(table.buf)).text;
  const pdfText = (await readPdf(pdf.buf)).pages.map((p) => p.text).join("\n");
  expect(docText).toContain("Садыков Эмир Маратович");
  const xlsx = await page.request.get(`/api/export?ids=${id}&format=xlsx&contacts=1`);
  expect(xlsx.status()).toBe(403);

  const all = bodies.join("\n") + docText + pdfText;
  for (const c of [...EMIR_CONTACTS, ...AIDA_CONTACTS]) expect(all, `контакт «${c}» попал к мастеру Б`).not.toContain(c);
});

test("Сценарий 9: смена статуса «Обучается» → «Выпускник, учится в вузе (КГТУ)», в истории старая запись с датой", async ({ page }) => {
  await login(page, "masterA");
  await page.goto("/students?q=Жумабекова");
  await page.getByRole("link", { name: "Жумабекова Аида Талантовна" }).click();
  await expect(page.getByTestId("student-status")).toContainText("Обучается");
  await page.getByTestId("st-lyceum").selectOption("GRADUATE");
  await page.getByTestId("st-after").selectOption("UNIVERSITY");
  await page.getByTestId("st-place").fill("КГТУ");
  await page.getByTestId("save-status").click();
  await expect(page.getByTestId("student-msg")).toHaveText("Статус сохранён.");
  await expect(page.getByTestId("student-status")).toContainText("Выпускник, учится в вузе (КГТУ)");
  const item = page.getByTestId("status-history-item").first();
  await expect(item).toContainText("Обучается");
  await expect(item).toContainText(/с \d\d\.\d\d\.\d{4} по \d\d\.\d\d\.\d{4}/);
});

test("Сценарий 10: архив — проект пропадает, находится через «Показать архив», возвращается; полное удаление только у администратора", async ({ page, browser }) => {
  await login(page, "masterA");
  const id = await openProject(page, "Шаг за шагом");
  await expect(page.getByTestId("delete-project")).toHaveCount(0);
  await page.getByTestId("archive-project").click();
  await expect(page.getByTestId("archived-badge")).toBeVisible();

  await page.goto("/");
  await search(page, "Шаг за шагом");
  expect(await titles(page)).not.toContain("Шаг за шагом");
  await page.getByTestId("more-filters").click();
  await page.getByTestId("show-archive").click();
  await page.waitForURL(/archive=1/);
  await page.keyboard.press("Escape");
  expect(await titles(page)).toContain("Шаг за шагом");

  await page.goto(`/projects/${id}`);
  await page.getByTestId("unarchive-project").click();
  await expect(page.getByTestId("archived-badge")).toHaveCount(0);
  await page.goto("/");
  await search(page, "Шаг за шагом");
  expect(await titles(page)).toContain("Шаг за шагом");

  // Администратор может удалить проект полностью.
  const ctx = await browser.newContext();
  const adm = await ctx.newPage();
  await login(adm, "admin");
  const oldId = await openProject(adm, "Старый проект: школьный сайт");
  adm.on("dialog", (d) => d.accept());
  await adm.getByTestId("delete-project").click();
  await adm.getByTestId("confirm-delete").click();
  await adm.waitForURL(/archive=1/);
  const r = await adm.goto(`/projects/${oldId}`);
  expect(r?.status()).toBe(404);
  await ctx.close();
});

test("Сценарий 11: карточка печатается на одном листе A4 с подписью мастера, PDF и Word совпадают по содержанию", async ({ page }) => {
  await login(page, "masterA");
  const id = await openProject(page, "АгроРацион: помощник животновода");
  await page.getByTestId("print-project").click();
  await expect(page.getByTestId("export-dialog")).toBeVisible();
  const pdfHref = await page.getByTestId("export-pdf").getAttribute("href");
  const docxHref = await page.getByTestId("export-docx").getAttribute("href");
  expect(await page.getByTestId("export-contacts").isChecked()).toBe(false);

  const pdf = await readPdf((await getBuffer(page.request, pdfHref!)).buf);
  expect(pdf.pages).toHaveLength(1);
  const pg = pdf.pages[0];
  expect(Math.round(pg.width)).toBe(595); // A4 книжная, 210 мм
  expect(Math.round(pg.height)).toBe(842);
  const word = await readDocx((await getBuffer(page.request, docxHref!)).buf);

  const expected = [
    "Лицей ИТ № 99 при Президенте КР", "Карточка проекта", "АгроРацион: помощник животновода",
    "Хакатон · Сельское хозяйство и животноводство · 2025–2026", "Описание", "Студенты",
    "Садыков Эмир Маратович", "Жумабекова Аида Талантовна", "Мастер: ____________________ / Айгуль Токтосунова",
  ];
  for (const s of expected) {
    expect(norm(pg.text), `в PDF нет «${s}»`).toContain(s);
    expect(norm(word.text), `в Word нет «${s}»`).toContain(s);
  }
  // Подпись — последняя строка листа.
  expect(pg.text.trim().split("\n").pop()).toContain("Мастер:");
  // Контактов нет, раз галочка не стояла.
  expect(pg.text).not.toMatch(ALL_PHONES);
  expect(word.text).not.toMatch(ALL_PHONES);
  // Word-версия тоже умещается на одну страницу (проверка через LibreOffice, если он установлен).
  const pagesWord = await convertDocxPages(Buffer.from(await (await page.request.get(docxHref!)).body()));
  if (pagesWord !== null) expect(pagesWord).toBe(1);
  expect(id).toBeTruthy();
});

test("Сценарий 12: таблица на 15 проектов — альбомный лист, группы по тематике, шапка на каждой странице, строки не рвутся, без контактов", async ({ page }) => {
  await login(page, "admin");
  await page.goto("/");
  const boxes = page.getByTestId("select-project");
  expect(await boxes.count()).toBeGreaterThanOrEqual(15);
  for (let i = 0; i < 15; i++) await boxes.nth(i).check();
  await expect(page.getByTestId("selected-count")).toHaveText("Выбрано: 15");
  await page.getByTestId("open-export").click();
  await page.getByTestId("export-view-table").check();
  await page.getByTestId("export-group").selectOption("topic");
  await page.getByTestId("export-title").fill("Проекты для министерства");
  const href = (await page.getByTestId("export-pdf").getAttribute("href"))!;
  expect(href).toContain("contacts=0");
  const pdf = await readPdf((await getBuffer(page.request, href)).buf);

  expect(pdf.pages.length).toBeGreaterThanOrEqual(2);
  for (const p of pdf.pages) expect(p.width).toBeGreaterThan(p.height); // альбомная
  // Шапка таблицы на каждой странице.
  for (const p of pdf.pages) expect(p.text).toMatch(/№\s+Название\s+Тип\s+Тематики\s+Год/);
  const all = pdf.pages.map((p) => p.text).join("\n");
  // Группы с количеством, сумма = 15.
  const groups = [...all.matchAll(/^\s*([А-ЯЁ][^\n(]+) \((\d+)\)\s*$/gm)].map((m) => Number(m[2]));
  expect(groups.length).toBeGreaterThan(1);
  expect(groups.reduce((a, b) => a + b, 0)).toBe(15);
  // Колонки «Контакты» и телефонов нет.
  expect(all).not.toContain("Контакты");
  expect(all).not.toMatch(ALL_PHONES);
  // Строка не рвётся: номер строки и мастер проекта на одной странице (проверяем по каждой странице).
  for (let n = 1; n <= 15; n++) {
    const pageWithN = pdf.pages.filter((p) => new RegExp(`^\\s*${n}\\s{2,}\\S`, "m").test(p.text));
    expect(pageWithN, `строка ${n}`).toHaveLength(1);
  }
  // В Word то же самое: альбомная страница, повтор шапки, запрет разрыва строк.
  const word = await readDocx((await getBuffer(page.request, href.replace("format=pdf", "format=docx"))).buf);
  expect(word.xml).toContain('w:orient="landscape"');
  expect(word.xml).toContain("<w:tblHeader/>");
  const rows = (word.xml.match(/<w:tr>|<w:tr /g) ?? []).length;
  const cant = (word.xml.match(/<w:cantSplit\/>/g) ?? []).length;
  expect(cant).toBe(rows);
  expect(word.text).not.toContain("Контакты");
  // С галочкой «контакты» колонка появляется.
  const withC = await readPdf((await getBuffer(page.request, href.replace("contacts=0", "contacts=1"))).buf);
  expect(withC.pages[0].text).toContain("Контакты");
});

test("Сценарий 13: файл Word открывается и редактируется (корректный OOXML, без защиты, текст — текст)", async ({ page }) => {
  await login(page, "masterA");
  const id = await openProject(page, "Чистый двор");
  const { buf, headers } = await getBuffer(page.request, `/api/export?ids=${id}&view=cards&contacts=0&format=docx`);
  expect(headers["content-type"]).toContain("wordprocessingml.document");
  const doc = await readDocx(buf);
  expect(doc.files).toEqual(expect.arrayContaining(["[Content_Types].xml", "word/document.xml", "_rels/.rels"]));
  expect(doc.settings).not.toContain("documentProtection");
  expect(doc.xml).not.toContain("<w:drawing>");
  expect(doc.text).toContain("Чистый двор");
  // LibreOffice (тот же движок, что многие используют вместо Word) открывает файл и сохраняет обратно.
  const pages = await convertDocxPages(buf);
  if (pages === null) test.info().annotations.push({ type: "note", description: "LibreOffice не установлен, конвертация пропущена" });
  else expect(pages).toBeGreaterThanOrEqual(1);
});

test("Сценарий 14: администратор объединяет теги «коровы» и «КРС», все проекты находятся по общему тегу", async ({ page }) => {
  await login(page, "admin");
  await search(page, "КРС");
  expect(await titles(page)).toEqual(["Умное пастбище"]);
  await page.goto("/admin/dictionaries");
  await page.getByTestId("tag-check-коровы").check();
  await page.getByTestId("tag-check-КРС").check();
  await page.getByTestId("merge-name-KEYWORD").fill("коровы");
  await page.getByTestId("merge-tags-KEYWORD").click();
  await expect(page.getByTestId("admin-msg")).toContainText("объединены в «коровы»");
  await expect(page.getByTestId("tag-check-КРС")).toHaveCount(0);
  await page.goto("/");
  await search(page, "коровы");
  const t = await titles(page);
  for (const title of ["Умное пастбище", "АгроРацион: помощник животновода", "Ветеринар онлайн"]) expect(t).toContain(title);
});

test("Дополнительно: экран 360 px без горизонтальной прокрутки", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await login(page, "masterA");
  for (const url of ["/", "/students", "/projects/new"]) {
    await page.goto(url);
    const w = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(w, url).toBeLessThanOrEqual(362);
  }
  await ctx.close();
});

/** Конвертирует docx в PDF через LibreOffice и возвращает число страниц, или null, если LibreOffice нет. */
async function convertDocxPages(buf: Buffer): Promise<number | null> {
  const bin = ["/usr/bin/soffice", "/usr/bin/libreoffice", "/Applications/LibreOffice.app/Contents/MacOS/soffice"].find((p) => fs.existsSync(p));
  if (!bin) return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "docx-"));
  const file = path.join(dir, "card.docx");
  fs.writeFileSync(file, buf);
  execFileSync(bin, ["--headless", `-env:UserInstallation=file://${dir}/profile`, "--convert-to", "pdf", "--outdir", dir, file], { timeout: 90_000, stdio: "ignore" });
  return (await readPdf(fs.readFileSync(path.join(dir, "card.pdf")))).pages.length;
}
