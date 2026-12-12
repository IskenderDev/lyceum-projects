import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function InvitePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  const inv = await prisma.invite.findUnique({ where: { token } });
  const valid = inv && !inv.usedAt && inv.expiresAt > new Date();

  async function accept(f: FormData) {
    "use server";
    const i = await prisma.invite.findUnique({ where: { token } });
    if (!i || i.usedAt || i.expiresAt < new Date()) redirect(`/invite/${token}`);
    const p1 = String(f.get("password") ?? "");
    const p2 = String(f.get("password2") ?? "");
    if (p1.length < 8) redirect(`/invite/${token}?error=short`);
    if (p1 !== p2) redirect(`/invite/${token}?error=mismatch`);
    if (await prisma.user.findUnique({ where: { email: i.email } })) redirect(`/invite/${token}?error=exists`);
    const user = await prisma.user.create({ data: { email: i.email, name: String(f.get("name") || i.name).trim(), role: i.role, passwordHash: await bcrypt.hash(p1, 10) } });
    await prisma.invite.update({ where: { id: i.id }, data: { usedAt: new Date() } });
    await prisma.auditLog.create({ data: { entity: "user", entityId: user.id, field: "создание", newValue: i.role, userId: user.id } });
    redirect("/login?registered=1");
  }

  const errors: Record<string, string> = {
    short: "Пароль должен быть не короче 8 символов.",
    mismatch: "Пароли не совпадают.",
    exists: "Пользователь с этой почтой уже есть. Попробуйте войти.",
  };
  return (
    <div className="mx-auto mt-10 max-w-sm">
      <div className="card">
        <h1 className="mb-2">Приглашение</h1>
        {!valid ? (
          <p>Ссылка недействительна или уже использована. Попросите администратора прислать новое приглашение.</p>
        ) : (
          <form action={accept} className="space-y-3">
            <p className="text-sm">Почта для входа: <b>{inv.email}</b>. Придумайте пароль.</p>
            <div><label className="label" htmlFor="name">Как вас зовут</label><input id="name" name="name" className="input" defaultValue={inv.name} /></div>
            <div><label className="label" htmlFor="password">Пароль (не короче 8 символов)</label><input id="password" name="password" type="password" className="input" required data-testid="invite-password" /></div>
            <div><label className="label" htmlFor="password2">Повторите пароль</label><input id="password2" name="password2" type="password" className="input" required data-testid="invite-password2" /></div>
            {sp.error && <p className="err">{errors[sp.error]}</p>}
            <button className="btn-primary w-full" data-testid="invite-accept">Создать учётную запись</button>
          </form>
        )}
      </div>
    </div>
  );
}
