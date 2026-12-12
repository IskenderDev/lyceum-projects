// Русские подписи для значений из списков. Интерфейс говорит обычным языком.
export const projectTypeLabel = {
  HACKATHON: "Хакатон",
  STARTUP: "Стартап",
  DIPLOMA: "Дипломный проект",
  CONTEST: "Конкурс/олимпиада",
  STUDY: "Учебный проект",
} as const;

export const projectStatusLabel = {
  IDEA: "Идея",
  IN_PROGRESS: "В разработке",
  DONE: "Завершён",
  EVOLVING: "Развивается дальше",
  DEPLOYED: "Внедрён",
} as const;

export const resultKindLabel = {
  WINNER_1: "Победитель, 1 место",
  WINNER_2: "Победитель, 2 место",
  WINNER_3: "Победитель, 3 место",
  FINALIST: "Финалист",
  PARTICIPANT: "Участник",
  DEFENDED: "Защищён",
  DEPLOYED: "Внедрён",
} as const;

/** Порядок для сортировки «по результату»: меньше — выше. */
export const resultRank: Record<string, number> = {
  WINNER_1: 1, WINNER_2: 2, WINNER_3: 3, DEPLOYED: 4, FINALIST: 5, DEFENDED: 6, PARTICIPANT: 7,
};

export const eventLevelLabel = {
  LYCEUM: "Лицейский",
  CITY: "Городской",
  NATIONAL: "Республиканский",
  INTERNATIONAL: "Международный",
} as const;

export const studentRoleLabel = {
  CAPTAIN: "Капитан",
  DEVELOPER: "Разработчик",
  DESIGNER: "Дизайнер",
  ANALYST: "Аналитик",
  OTHER: "Другое",
} as const;

export const lyceumStatusLabel = {
  STUDYING: "Обучается",
  GRADUATE: "Выпускник",
  EXPELLED: "Отчислен/переведён",
  ACADEMIC_LEAVE: "Академический отпуск",
} as const;

export const afterStatusLabel = {
  IN_LYCEUM: "Ещё учится в лицее",
  UNIVERSITY: "Учится в вузе",
  COLLEGE: "Учится в колледже",
  WORK_IN_FIELD: "Работает по специальности",
  WORK_OTHER: "Работает не по специальности",
  OWN_BUSINESS: "Свой бизнес",
  ARMY: "Служба в армии",
  ABROAD: "Уехал за рубеж",
  UNKNOWN: "Нет данных",
} as const;

/** Подписи для фильтра «Статус студентов». */
export const studentFilterLabel: Record<string, string> = {
  GRADUATE: "Есть выпускники",
  UNIVERSITY: "Есть те, кто учится в вузе",
  COLLEGE: "Есть те, кто учится в колледже",
  WORK: "Есть те, кто работает",
  OWN_BUSINESS: "Есть те, у кого свой бизнес",
  ABROAD: "Есть те, кто уехал за рубеж",
  STUDYING: "Есть те, кто сейчас учится в лицее",
};

export function fullName(s: { lastName: string; firstName: string; middleName?: string | null }) {
  return [s.lastName, s.firstName, s.middleName].filter(Boolean).join(" ");
}

export function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "";
  const x = typeof d === "string" ? new Date(d) : d;
  return x.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Bishkek" });
}

/** Полное название лицея (для документов, где нужно официально). */
export function lyceumName() {
  return process.env.LYCEUM_NAME || "Профессиональный лицей информационных технологий № 99 при Президенте КР";
}

/** Короткое название для шапки печати. */
export function lyceumShortName() {
  return process.env.LYCEUM_SHORT_NAME || "Лицей ИТ № 99 при Президенте КР";
}
