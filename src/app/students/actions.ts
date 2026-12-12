"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireViewer, canEditStudent } from "@/lib/access";
import { logChanges } from "@/lib/audit";
import { rebuildSearchText, projectIdsForStudent } from "@/lib/searchText";
import type { LyceumStatus, AfterStatus } from "@/generated/prisma/enums";
import { lyceumStatusLabel, afterStatusLabel } from "@/lib/labels";

export type ActionResult = { ok: true } | { ok: false; error: string };

/** Меняет статус студента. Старый статус уходит в историю с датой, с которой он действовал. */
export async function updateStudentStatus(id: string, form: { lyceumStatus: string; afterStatus: string; afterPlace: string }): Promise<ActionResult> {
  const v = await requireViewer();
  if (!(await canEditStudent(v, id))) return { ok: false, error: "Менять статус могут мастер этого студента и администратор." };
  if (!(form.lyceumStatus in lyceumStatusLabel) || !(form.afterStatus in afterStatusLabel)) return { ok: false, error: "Выберите статус из списка." };
  const s = await prisma.student.findUnique({ where: { id } });
  if (!s) return { ok: false, error: "Студент не найден." };
  const place = form.afterPlace.trim() || null;
  const now = new Date();
  const changed = s.lyceumStatus !== form.lyceumStatus || s.afterStatus !== form.afterStatus || (s.afterPlace ?? null) !== place;
  await prisma.$transaction(async (tx) => {
    if (changed) {
      await tx.studentStatusHistory.create({
        data: { studentId: id, lyceumStatus: s.lyceumStatus, afterStatus: s.afterStatus, afterPlace: s.afterPlace, validFrom: s.statusUpdatedAt, changedAt: now, changedById: v.id },
      });
    }
    // Даже если статус не изменился, дата подтверждения обновляется: значит, данные проверены.
    await tx.student.update({
      where: { id },
      data: { lyceumStatus: form.lyceumStatus as LyceumStatus, afterStatus: form.afterStatus as AfterStatus, afterPlace: place, statusUpdatedAt: now },
    });
  });
  await logChanges(
    "student", id,
    { lyceumStatus: lyceumStatusLabel[s.lyceumStatus], afterStatus: afterStatusLabel[s.afterStatus], afterPlace: s.afterPlace },
    { lyceumStatus: lyceumStatusLabel[form.lyceumStatus as LyceumStatus], afterStatus: afterStatusLabel[form.afterStatus as AfterStatus], afterPlace: place },
    v.id,
  );
  revalidatePath(`/students/${id}`);
  revalidatePath("/students");
  return { ok: true };
}

/** Меняет ФИО, группу и контакты студента. */
export async function updateStudentInfo(
  id: string,
  form: { lastName: string; firstName: string; middleName: string; group: string; gradYear: string; phone: string; telegram: string; email: string; consent: boolean; consentByParent: boolean },
): Promise<ActionResult> {
  const v = await requireViewer();
  if (!(await canEditStudent(v, id))) return { ok: false, error: "Менять данные могут мастер этого студента и администратор." };
  if (!form.lastName.trim() || !form.firstName.trim()) return { ok: false, error: "Укажите фамилию и имя." };
  const y = Number(form.gradYear);
  if (!Number.isInteger(y) || y < 2000 || y > 2100) return { ok: false, error: "Укажите год выпуска, например 2027." };
  if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim())) return { ok: false, error: "E-mail выглядит неправильно." };
  const s = await prisma.student.findUnique({ where: { id } });
  if (!s) return { ok: false, error: "Студент не найден." };
  const data = {
    lastName: form.lastName.trim(), firstName: form.firstName.trim(), middleName: form.middleName.trim() || null,
    group: form.group.trim(), gradYear: y, phone: form.phone.trim() || null, telegram: form.telegram.trim() || null,
    email: form.email.trim() || null, consent: form.consent, consentByParent: form.consentByParent,
    consentDate: form.consent ? (s.consent ? s.consentDate : new Date()) : null,
  };
  await prisma.student.update({ where: { id }, data });
  const pick = (o: Record<string, unknown>) => ({ lastName: o.lastName, firstName: o.firstName, middleName: o.middleName, group: o.group, gradYear: o.gradYear, consent: o.consent ? "да" : "нет", contacts: [o.phone, o.telegram, o.email].some(Boolean) ? "изменены" : "нет" });
  const before = pick(s as unknown as Record<string, unknown>);
  const after = pick(data);
  // Сами контакты в журнал не пишем, только факт изменения.
  if (s.phone !== data.phone || s.telegram !== data.telegram || s.email !== data.email) {
    before.contacts = "прежние";
    after.contacts = "изменены";
  } else after.contacts = before.contacts;
  await logChanges("student", id, before, after, v.id);
  await rebuildSearchText(await projectIdsForStudent(id));
  revalidatePath(`/students/${id}`);
  return { ok: true };
}
