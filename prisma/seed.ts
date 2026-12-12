/* Демо-данные: 20 вымышленных проектов, покрывающих все тест-сценарии.
   Все люди, телефоны и адреса выдуманы. */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import type { ProjectType, ProjectStatus, ResultKind, StudentRole, LyceumStatus, AfterStatus } from "../src/generated/prisma/enums";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

export const ACCOUNTS = {
  admin: { email: process.env.SEED_ADMIN_EMAIL || "admin@lyceum.test", password: process.env.SEED_ADMIN_PASSWORD || "Admin123!", name: "Завуч Жыпар Асанова" },
  masterA: { email: process.env.SEED_MASTER_A_EMAIL || "master.a@lyceum.test", password: process.env.SEED_MASTER_A_PASSWORD || "MasterA123!", name: "Айгуль Токтосунова" },
  masterB: { email: process.env.SEED_MASTER_B_EMAIL || "master.b@lyceum.test", password: process.env.SEED_MASTER_B_PASSWORD || "MasterB123!", name: "Бакыт Осмонов" },
};

const TOPICS: [string, string[]][] = [
  ["Экология и охрана природы", ["экология", "природа", "окружающая среда", "мусор", "отходы", "переработка", "загрязнение", "климат", "чистый воздух"]],
  ["Сельское хозяйство и животноводство", ["агро", "фермеры", "ферма", "животноводство", "скот", "урожай", "теплица", "полив", "пастбище", "растениеводство"]],
  ["Инклюзия и доступная среда", ["ОВЗ", "инвалидность", "люди с инвалидностью", "слабовидящие", "слабослышащие", "доступная среда", "инклюзивное образование", "колясочники"]],
  ["Здоровье и медицина", ["медицина", "здоровье", "больница", "врачи", "лекарства", "здоровый образ жизни"]],
  ["Образование", ["обучение", "школа", "учёба", "уроки", "учебник", "педагоги"]],
  ["Культура, язык и история", ["культура", "кыргызский язык", "история", "музей", "традиции", "литература"]],
  ["Город и транспорт", ["город", "транспорт", "автобус", "пробки", "парковка", "дороги"]],
  ["Безопасность", ["безопасность", "кибербезопасность", "мошенничество", "защита данных"]],
  ["Финансы и экономика", ["финансы", "деньги", "экономика", "бюджет", "финансовая грамотность"]],
  ["Туризм", ["туризм", "путешествия", "гиды", "туристы"]],
  ["Социальная помощь", ["волонтёры", "благотворительность", "пожилые", "социальная поддержка"]],
  ["Энергетика и ресурсосбережение", ["энергия", "электричество", "солнечные панели", "экономия воды", "энергосбережение"]],
  ["Спорт", ["спорт", "тренировки", "фитнес", "соревнования"]],
  ["Государственные услуги", ["госуслуги", "госорганы", "документы", "справки"]],
  ["Наука и исследования", ["наука", "исследование", "эксперимент", "научная работа"]],
];
const AUDIENCES = ["Дети", "Школьники", "Студенты", "Педагоги", "Пенсионеры", "Люди с ОВЗ", "Фермеры", "Малый бизнес", "Госорганы", "Жители города", "Жители села"];
const KINDS = ["Веб-сервис", "Мобильное приложение", "Telegram-бот", "Игра", "Устройство/IoT", "AI-сервис", "Сайт", "Исследование без продукта"];
const INDUSTRIES: [string, string][] = [
  ["EdTech", "образование"], ["EcoTech", "экология"], ["AgroTech", "сельское хозяйство"], ["HealthTech", "здоровье"],
  ["FinTech", "финансы"], ["GovTech", "госуслуги"], ["GameDev", "игры"], ["Другое", ""],
];
const YEARS = [2022, 2023, 2024, 2025, 2026];

type S = { key: string; last: string; first: string; middle?: string; group: string; grad: number; ly: LyceumStatus; after: AfterStatus; place?: string; phone?: string; tg?: string; email?: string; updated?: string; minor?: boolean };
const STUDENTS: S[] = [
  { key: "emir", last: "Садыков", first: "Эмир", middle: "Маратович", group: "11М", grad: 2027, ly: "STUDYING", after: "IN_LYCEUM", phone: "+996 700 111 201", tg: "@emir_sad", email: "emir.sadykov@example.kg", minor: true },
  { key: "aida", last: "Жумабекова", first: "Аида", middle: "Талантовна", group: "11М", grad: 2027, ly: "STUDYING", after: "IN_LYCEUM", phone: "+996 700 111 202", tg: "@aida_zh", email: "aida.zh@example.kg", minor: true },
  { key: "timur", last: "Абдыкалыков", first: "Тимур", middle: "Русланович", group: "10М", grad: 2028, ly: "STUDYING", after: "IN_LYCEUM", phone: "+996 700 111 203", tg: "@timur_abd", minor: true },
  { key: "nazik", last: "Касымова", first: "Назик", middle: "Эрмековна", group: "10М", grad: 2028, ly: "STUDYING", after: "IN_LYCEUM", phone: "+996 700 111 204", email: "nazik.k@example.kg", minor: true },
  { key: "bekzat", last: "Орозбеков", first: "Бекзат", middle: "Айбекович", group: "11М", grad: 2027, ly: "STUDYING", after: "IN_LYCEUM", phone: "+996 700 111 205", tg: "@bekzat_o", minor: true },
  { key: "dana", last: "Исакова", first: "Дана", middle: "Кубанычбековна", group: "11М", grad: 2027, ly: "STUDYING", after: "IN_LYCEUM", phone: "+996 700 111 206", minor: true },
  { key: "arsen", last: "Мамбетов", first: "Арсен", middle: "Нурланович", group: "ВЫП-2025", grad: 2025, ly: "GRADUATE", after: "UNIVERSITY", place: "КГТУ им. И. Раззакова", phone: "+996 700 111 207", tg: "@arsen_m", updated: "2025-07-15" },
  { key: "kamila", last: "Турдубаева", first: "Камила", middle: "Азаматовна", group: "ВЫП-2025", grad: 2025, ly: "GRADUATE", after: "UNIVERSITY", place: "АУЦА", email: "kamila.t@example.kg", updated: "2025-08-20" },
  { key: "erlan", last: "Сыдыков", first: "Эрлан", middle: "Бакытович", group: "ВЫП-2024", grad: 2024, ly: "GRADUATE", after: "WORK_IN_FIELD", place: "Веб-студия «Ала-Тоо Софт»", phone: "+996 700 111 209", updated: "2024-09-10" },
  { key: "aliya", last: "Бообекова", first: "Алия", middle: "Маратовна", group: "ВЫП-2024", grad: 2024, ly: "GRADUATE", after: "ABROAD", place: "Германия", tg: "@aliya_boo", updated: "2024-10-01" },
  { key: "ruslan", last: "Ниязов", first: "Руслан", middle: "Эмилевич", group: "ВЫП-2023", grad: 2023, ly: "GRADUATE", after: "OWN_BUSINESS", place: "Своя ферма в Чуйской области", phone: "+996 700 111 211", updated: "2024-02-01" },
  { key: "meerim", last: "Абдраева", first: "Мээрим", middle: "Жолдошевна", group: "ВЫП-2025", grad: 2025, ly: "GRADUATE", after: "COLLEGE", place: "Бишкекский колледж связи", email: "meerim.a@example.kg", updated: "2025-09-05" },
  { key: "daniyar", last: "Токтоматов", first: "Данияр", middle: "Улукбекович", group: "9М-1", grad: 2029, ly: "STUDYING", after: "IN_LYCEUM", phone: "+996 700 111 213", minor: true },
  { key: "sezim", last: "Эсенгулова", first: "Сезим", middle: "Айдаровна", group: "9М-2", grad: 2029, ly: "STUDYING", after: "IN_LYCEUM", tg: "@sezim_e", minor: true },
  { key: "azamat", last: "Чынгышев", first: "Азамат", middle: "Таалайбекович", group: "10М", grad: 2028, ly: "ACADEMIC_LEAVE", after: "IN_LYCEUM", phone: "+996 700 111 215", minor: true },
  { key: "adilet", last: "Курманов", first: "Адилет", middle: "Сапарович", group: "ВЫП-2024", grad: 2024, ly: "GRADUATE", after: "ARMY", updated: "2024-11-11" },
  { key: "zarina", last: "Байматова", first: "Зарина", middle: "Омурбековна", group: "11М", grad: 2027, ly: "STUDYING", after: "IN_LYCEUM", phone: "+996 700 111 217", email: "zarina.b@example.kg", minor: true },
  { key: "islam", last: "Алиев", first: "Ислам", middle: "Расулович", group: "ВЫП-2025", grad: 2025, ly: "GRADUATE", after: "WORK_OTHER", place: "Кафе «Нават»", updated: "2025-06-30" },
];

type P = {
  title: string; summary: string; type: ProjectType; topics: string[]; aud: string[]; kind: string; ind?: string;
  tech?: string[]; kw?: string[]; event?: string; result?: ResultKind; resultText?: string; year: number;
  status: ProjectStatus; master: "A" | "B" | "AB"; students: [string, StudentRole][]; links?: string[]; isPublic?: boolean; archived?: boolean;
};

const EVENTS = [
  { name: "Эко-хакатон «Зелёный код»", organizer: "Городской эко-центр (демо)", date: "2025-11-15", city: "Бишкек", level: "CITY" as const, url: "https://example.org/green-code" },
  { name: "AgroHack KG", organizer: "Ассоциация фермеров (демо)", date: "2026-03-20", city: "Бишкек", level: "NATIONAL" as const, url: "https://example.org/agrohack" },
  { name: "Хакатон «Город для всех»", organizer: "Мэрия (демо)", date: "2024-10-05", city: "Бишкек", level: "CITY" as const },
  { name: "Республиканский конкурс IT-проектов «Жаш Инноватор»", organizer: "Министерство образования (демо)", date: "2025-04-18", city: "Бишкек", level: "NATIONAL" as const },
  { name: "Лицейская научная конференция", organizer: "Лицей", date: "2026-02-10", city: "Бишкек", level: "LYCEUM" as const },
  { name: "Central Asia Youth Hackathon", organizer: "Международный фонд (демо)", date: "2025-12-06", city: "Алматы", level: "INTERNATIONAL" as const },
];

const PROJECTS: P[] = [
  // --- Сельское хозяйство (сценарии 1, 4, 14) ---
  { title: "АгроРацион: помощник животновода", summary: "Мобильное приложение помогает фермеру рассчитать рацион и закупку кормов для скота на месяц вперёд. Учитывает вес животных, сезон и цены на местном рынке, напоминает о прививках.", type: "HACKATHON", topics: ["Сельское хозяйство и животноводство"], aud: ["Фермеры", "Жители села"], kind: "Мобильное приложение", ind: "AgroTech", tech: ["Flutter", "Firebase"], kw: ["коровы", "рацион"], event: "AgroHack KG", result: "WINNER_1", year: 2025, status: "EVOLVING", master: "A", students: [["emir", "CAPTAIN"], ["aida", "DEVELOPER"]], links: ["https://github.com/example/agroration"], isPublic: true },
  { title: "Умное пастбище", summary: "GPS-ошейники и карта помогают пастухам следить за стадом крупного рогатого скота на летних пастбищах и не терять животных в горах.", type: "STARTUP", topics: ["Сельское хозяйство и животноводство"], aud: ["Фермеры"], kind: "Устройство/IoT", ind: "AgroTech", tech: ["Arduino", "LoRa", "React"], kw: ["КРС", "пастбище"], year: 2025, status: "IN_PROGRESS", master: "B", students: [["bekzat", "CAPTAIN"], ["dana", "DESIGNER"]] },
  { title: "Теплица под контролем", summary: "Датчики влажности и температуры с автоматическим поливом. Фермер получает сообщения в Telegram, когда растениям не хватает воды.", type: "CONTEST", topics: ["Сельское хозяйство и животноводство", "Энергетика и ресурсосбережение"], aud: ["Фермеры", "Малый бизнес"], kind: "Telegram-бот", ind: "AgroTech", tech: ["Python", "ESP32"], kw: ["теплица", "полив"], event: "Республиканский конкурс IT-проектов «Жаш Инноватор»", result: "FINALIST", year: 2024, status: "DONE", master: "A", students: [["arsen", "CAPTAIN"], ["kamila", "ANALYST"]] },
  { title: "Ветеринар онлайн", summary: "Сервис для сельских жителей: по фото и описанию симптомов подсказывает, когда корове или овце срочно нужен ветеринар, и показывает ближайших специалистов.", type: "DIPLOMA", topics: ["Сельское хозяйство и животноводство", "Здоровье и медицина"], aud: ["Фермеры", "Жители села"], kind: "AI-сервис", ind: "AgroTech", tech: ["Python", "FastAPI"], kw: ["коровы", "ветеринария"], result: "DEFENDED", resultText: "Оценка «отлично»", year: 2023, status: "DONE", master: "B", students: [["ruslan", "CAPTAIN"]] },

  // --- Инклюзия (сценарий 2) ---
  { title: "Говорящий навигатор по лицею", summary: "Голосовой помощник ведёт по зданию лицея людей с нарушением зрения: метки у дверей и подсказки в телефоне.", type: "HACKATHON", topics: ["Инклюзия и доступная среда"], aud: ["Люди с ОВЗ", "Школьники"], kind: "Мобильное приложение", ind: "EdTech", tech: ["Kotlin", "BLE"], kw: ["навигация"], event: "Хакатон «Город для всех»", result: "WINNER_2", year: 2024, status: "DONE", master: "A", students: [["erlan", "CAPTAIN"], ["aliya", "DESIGNER"]], isPublic: true },
  { title: "Аудиоучебник по истории", summary: "Озвученные параграфы учебника истории Кыргызстана с удобной навигацией голосом. Сделан по просьбе учителей для слабовидящих учеников и всех, кто лучше запоминает на слух.", type: "STUDY", topics: ["Образование", "Культура, язык и история"], aud: ["Школьники", "Педагоги"], kind: "Сайт", ind: "EdTech", tech: ["Next.js"], kw: ["аудиокнига"], year: 2025, status: "DONE", master: "B", students: [["zarina", "DEVELOPER"], ["daniyar", "OTHER"]] },
  { title: "Пандус-карта Бишкека", summary: "Карта доступности кафе, аптек и остановок для колясочников. Жители сами отмечают, где есть пандус.", type: "STARTUP", topics: ["Инклюзия и доступная среда", "Город и транспорт"], aud: ["Люди с ОВЗ", "Жители города"], kind: "Веб-сервис", ind: "GovTech", tech: ["React", "Leaflet"], kw: ["пандус"], year: 2026, status: "IN_PROGRESS", master: "A", students: [["nazik", "CAPTAIN"], ["timur", "DEVELOPER"]] },

  // --- Экология (сценарии 3, 5) ---
  { title: "Чистый двор", summary: "Бот принимает фото стихийных свалок, ставит точку на карте и передаёт заявку в коммунальную службу. Показывает, сколько мусора уже убрали.", type: "HACKATHON", topics: ["Экология и охрана природы"], aud: ["Жители города"], kind: "Telegram-бот", ind: "EcoTech", tech: ["Python", "aiogram"], kw: ["свалки"], event: "Эко-хакатон «Зелёный код»", result: "WINNER_1", year: 2025, status: "DEPLOYED", master: "A", students: [["emir", "DEVELOPER"], ["zarina", "CAPTAIN"]], isPublic: true },
  { title: "ЭкоКвест для школьников", summary: "Игра, в которой дети сортируют отходы и узнают, что происходит с пластиком после переработки.", type: "HACKATHON", topics: ["Экология и охрана природы", "Образование"], aud: ["Дети", "Школьники"], kind: "Игра", ind: "GameDev", tech: ["Unity"], kw: ["сортировка"], event: "Central Asia Youth Hackathon", result: "PARTICIPANT", year: 2025, status: "DONE", master: "B", students: [["sezim", "DESIGNER"], ["daniyar", "DEVELOPER"]] },
  { title: "Воздух Бишкека", summary: "Датчики качества воздуха на крышах школ и карта загрязнения в реальном времени. Предупреждает родителей в дни смога.", type: "HACKATHON", topics: ["Экология и охрана природы", "Здоровье и медицина"], aud: ["Жители города", "Дети"], kind: "Устройство/IoT", ind: "EcoTech", tech: ["Arduino", "Grafana"], kw: ["смог"], event: "Хакатон «Город для всех»", result: "FINALIST", year: 2024, status: "DONE", master: "A", students: [["arsen", "DEVELOPER"], ["meerim", "ANALYST"]] },
  { title: "Зелёные баллы", summary: "Приложение начисляет баллы за сдачу вторсырья и обменивает их на скидки в местных магазинах.", type: "STARTUP", topics: ["Экология и охрана природы", "Финансы и экономика"], aud: ["Жители города", "Малый бизнес"], kind: "Мобильное приложение", ind: "EcoTech", tech: ["React Native"], kw: ["вторсырьё"], year: 2025, status: "IN_PROGRESS", master: "B", students: [["bekzat", "DEVELOPER"]] },

  // --- Прочие тематики ---
  { title: "Финграмотность в кармане", summary: "Короткие уроки и тесты о личном бюджете, кредитах и мошенничестве для старшеклассников и пенсионеров.", type: "CONTEST", topics: ["Финансы и экономика", "Образование"], aud: ["Школьники", "Пенсионеры"], kind: "Мобильное приложение", ind: "FinTech", tech: ["Flutter"], kw: ["бюджет"], event: "Республиканский конкурс IT-проектов «Жаш Инноватор»", result: "WINNER_3", year: 2024, status: "DONE", master: "A", students: [["kamila", "CAPTAIN"]] },
  { title: "Мой автобус", summary: "Показывает, где сейчас маршрутка и сколько ждать на остановке. Данные собирают сами пассажиры.", type: "HACKATHON", topics: ["Город и транспорт"], aud: ["Жители города", "Студенты"], kind: "Веб-сервис", ind: "GovTech", tech: ["Vue", "Node.js"], kw: ["маршрутки"], event: "Эко-хакатон «Зелёный код»", result: "PARTICIPANT", year: 2025, status: "IDEA", master: "B", students: [["timur", "CAPTAIN"]] },
  { title: "Справка за 5 минут", summary: "Бот подсказывает, какие документы нужны для получения справки в госорганах, и заранее записывает в очередь.", type: "DIPLOMA", topics: ["Государственные услуги"], aud: ["Жители города", "Госорганы"], kind: "Telegram-бот", ind: "GovTech", tech: ["Python"], kw: ["очередь"], result: "DEFENDED", resultText: "Оценка «хорошо»", year: 2024, status: "DONE", master: "A", students: [["adilet", "CAPTAIN"]] },
  { title: "Тропы Иссык-Куля", summary: "Путеводитель по пешим маршрутам с офлайн-картами и рассказами местных гидов на кыргызском и русском языках.", type: "STARTUP", topics: ["Туризм", "Культура, язык и история"], aud: ["Студенты", "Малый бизнес"], kind: "Мобильное приложение", ind: "Другое", tech: ["Flutter"], kw: ["маршруты"], year: 2023, status: "EVOLVING", master: "B", students: [["aliya", "CAPTAIN"], ["islam", "OTHER"]] },
  { title: "Кибер-дозор", summary: "Тренажёр, который учит распознавать фишинговые письма и мошеннические звонки.", type: "CONTEST", topics: ["Безопасность"], aud: ["Пенсионеры", "Школьники"], kind: "Веб-сервис", ind: "Другое", tech: ["Django"], kw: ["фишинг"], event: "Лицейская научная конференция", result: "WINNER_1", year: 2025, status: "DONE", master: "A", students: [["dana", "CAPTAIN"], ["aida", "ANALYST"]] },
  { title: "Солнце на крыше", summary: "Исследование: сколько электричества может дать солнечная панель на крыше лицея в разные месяцы.", type: "STUDY", topics: ["Энергетика и ресурсосбережение", "Наука и исследования"], aud: ["Педагоги", "Школьники"], kind: "Исследование без продукта", ind: "Другое", year: 2025, status: "DONE", master: "B", students: [["azamat", "ANALYST"]] },
  { title: "Шаг за шагом", summary: "Шагомер-соревнование между классами, мотивирует больше двигаться на переменах.", type: "STUDY", topics: ["Спорт", "Здоровье и медицина"], aud: ["Школьники"], kind: "Мобильное приложение", ind: "HealthTech", tech: ["Swift"], year: 2026, status: "IDEA", master: "A", students: [["sezim", "CAPTAIN"]] },
  { title: "Добрые соседи", summary: "Сервис, где волонтёры находят пожилых соседей, которым нужна помощь с покупками или лекарствами.", type: "HACKATHON", topics: ["Социальная помощь"], aud: ["Пенсионеры", "Жители города"], kind: "Веб-сервис", ind: "Другое", tech: ["Next.js", "PostgreSQL"], kw: ["волонтёры"], event: "Central Asia Youth Hackathon", result: "FINALIST", year: 2025, status: "IN_PROGRESS", master: "AB", students: [["nazik", "DEVELOPER"], ["islam", "CAPTAIN"]] },
  { title: "Старый проект: школьный сайт", summary: "Первый сайт лицейского кружка программирования. Перенесён в архив, сайт больше не поддерживается.", type: "STUDY", topics: ["Образование"], aud: ["Школьники"], kind: "Сайт", ind: "EdTech", tech: ["HTML", "CSS"], year: 2022, status: "DONE", master: "B", students: [["erlan", "DEVELOPER"]], archived: true },
];

async function main() {
  // Очистка (только для демо-базы)
  await prisma.$transaction([
    prisma.auditLog.deleteMany(), prisma.projectDraft.deleteMany(), prisma.savedSelection.deleteMany(),
    prisma.projectFile.deleteMany(), prisma.projectStudent.deleteMany(), prisma.projectMaster.deleteMany(),
    prisma.projectTag.deleteMany(), prisma.projectTopic.deleteMany(), prisma.projectAudience.deleteMany(),
    prisma.project.deleteMany(), prisma.studentStatusHistory.deleteMany(), prisma.student.deleteMany(),
    prisma.tag.deleteMany(), prisma.event.deleteMany(), prisma.academicYear.deleteMany(), prisma.topic.deleteMany(),
    prisma.audience.deleteMany(), prisma.productKind.deleteMany(), prisma.industry.deleteMany(),
    prisma.invite.deleteMany(), prisma.user.deleteMany(),
  ]);

  const mkUser = async (a: { email: string; password: string; name: string }, role: "ADMIN" | "MASTER") =>
    prisma.user.create({ data: { email: a.email, name: a.name, role, passwordHash: await bcrypt.hash(a.password, 10) } });
  const admin = await mkUser(ACCOUNTS.admin, "ADMIN");
  const A = await mkUser(ACCOUNTS.masterA, "MASTER");
  const B = await mkUser(ACCOUNTS.masterB, "MASTER");

  const topic: Record<string, string> = {};
  for (const [i, [name, synonyms]] of TOPICS.entries()) topic[name] = (await prisma.topic.create({ data: { name, synonyms, sort: i } })).id;
  const aud: Record<string, string> = {};
  for (const [i, name] of AUDIENCES.entries()) aud[name] = (await prisma.audience.create({ data: { name, sort: i } })).id;
  const kind: Record<string, string> = {};
  for (const [i, name] of KINDS.entries()) kind[name] = (await prisma.productKind.create({ data: { name, sort: i } })).id;
  const ind: Record<string, string> = {};
  for (const [i, [name, hint]] of INDUSTRIES.entries()) ind[name] = (await prisma.industry.create({ data: { name, hint, sort: i } })).id;
  const year: Record<number, string> = {};
  for (const y of YEARS) year[y] = (await prisma.academicYear.create({ data: { startYear: y, label: `${y}–${y + 1}` } })).id;
  const ev: Record<string, string> = {};
  for (const e of EVENTS) ev[e.name] = (await prisma.event.create({ data: { ...e, date: new Date(e.date) } })).id;

  const st: Record<string, string> = {};
  for (const s of STUDENTS) {
    const updated = s.updated ? new Date(s.updated) : new Date("2025-09-01");
    const created = await prisma.student.create({
      data: {
        lastName: s.last, firstName: s.first, middleName: s.middle, group: s.group, gradYear: s.grad,
        lyceumStatus: s.ly, afterStatus: s.after, afterPlace: s.place, statusUpdatedAt: updated,
        phone: s.phone, telegram: s.tg, email: s.email, consent: true, consentDate: new Date("2025-09-01"), consentByParent: !!s.minor,
        createdById: null,
      },
    });
    st[s.key] = created.id;
    if (s.ly === "GRADUATE") {
      await prisma.studentStatusHistory.create({
        data: { studentId: created.id, lyceumStatus: "STUDYING", afterStatus: "IN_LYCEUM", validFrom: new Date(`${s.grad - 3}-09-01`), changedAt: updated, changedById: admin.id },
      });
    }
  }

  const tagIds = async (names: string[] | undefined, k: "KEYWORD" | "TECH") => {
    const out: string[] = [];
    for (const name of names ?? []) out.push((await prisma.tag.upsert({ where: { kind_name: { kind: k, name } }, create: { kind: k, name }, update: {} })).id);
    return out;
  };

  let t = new Date("2026-01-01T09:00:00Z").getTime();
  for (const p of PROJECTS) {
    const masters = p.master === "AB" ? [A.id, B.id] : [p.master === "A" ? A.id : B.id];
    const tags = [...(await tagIds(p.kw, "KEYWORD")), ...(await tagIds(p.tech, "TECH"))];
    t += 3600_000;
    await prisma.project.create({
      data: {
        title: p.title, summary: p.summary, type: p.type, status: p.status, isPublic: !!p.isPublic, links: p.links ?? [],
        productKindId: kind[p.kind], industryId: p.ind ? ind[p.ind] : null, eventId: p.event ? ev[p.event] : null,
        resultKind: p.result, resultText: p.resultText, yearId: year[p.year], createdById: masters[0],
        archivedAt: p.archived ? new Date("2025-06-01") : null, createdAt: new Date(t),
        topics: { create: p.topics.map((n) => ({ topicId: topic[n] })) },
        audiences: { create: p.aud.map((n) => ({ audienceId: aud[n] })) },
        tags: { create: tags.map((tagId) => ({ tagId })) },
        masters: { create: masters.map((userId) => ({ userId })) },
        students: { create: p.students.map(([k, role]) => ({ studentId: st[k], role })) },
      },
    });
  }

  // Текст для поиска
  const { rebuildSearchText } = await import("../src/lib/searchText");
  await rebuildSearchText();
  console.log(`Готово: ${PROJECTS.length} проектов, ${STUDENTS.length} студентов, 3 пользователя.`);
  console.log(`Админ: ${ACCOUNTS.admin.email} / ${ACCOUNTS.admin.password}`);
  console.log(`Мастер А: ${ACCOUNTS.masterA.email} / ${ACCOUNTS.masterA.password}`);
  console.log(`Мастер Б: ${ACCOUNTS.masterB.email} / ${ACCOUNTS.masterB.password}`);
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
