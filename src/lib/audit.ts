import { prisma } from "@/lib/db";

/** Пишет в журнал изменённые поля: кто, когда, какое поле, было → стало. */
export async function logChanges(
  entity: string,
  entityId: string,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  userId: string | null,
) {
  const rows: { entity: string; entityId: string; field: string; oldValue: string | null; newValue: string | null; userId: string | null }[] = [];
  const fmt = (v: unknown) => (v === null || v === undefined || v === "" ? null : Array.isArray(v) ? v.join(", ") : v instanceof Date ? v.toISOString() : String(v));
  if (!before) {
    rows.push({ entity, entityId, field: "создание", oldValue: null, newValue: null, userId });
  } else {
    for (const [field, value] of Object.entries(after)) {
      const o = fmt(before[field]);
      const n = fmt(value);
      if (o !== n) rows.push({ entity, entityId, field, oldValue: o, newValue: n, userId });
    }
  }
  if (rows.length) await prisma.auditLog.createMany({ data: rows });
}

export const FIELD_LABEL: Record<string, string> = {
  создание: "Создание",
  title: "Название",
  summary: "Описание",
  type: "Тип",
  topics: "Тематики",
  audiences: "Для кого",
  industry: "Отрасль",
  productKind: "Вид продукта",
  technologies: "Технологии",
  keywords: "Ключевые слова",
  event: "Мероприятие",
  resultKind: "Результат",
  resultText: "Результат (текст)",
  year: "Учебный год",
  masters: "Мастера",
  links: "Ссылки",
  status: "Статус проекта",
  isPublic: "Публичный",
  students: "Студенты",
  archived: "Архив",
  files: "Файлы",
  lyceumStatus: "Статус в лицее",
  afterStatus: "Статус после лицея",
  afterPlace: "Где именно",
  phone: "Телефон",
  telegram: "Telegram",
  email: "E-mail",
  group: "Группа",
  gradYear: "Год выпуска",
  name: "ФИО",
  consent: "Согласие",
};
