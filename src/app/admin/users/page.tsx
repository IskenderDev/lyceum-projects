import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/access";
import { fmtDate } from "@/lib/labels";
import AdminNav from "@/components/AdminNav";
import { createInvite, setUserRole, setUserBlocked, revokeInvite } from "../actions";

export const dynamic = "force-dynamic";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ msg?: string; invite?: string }> }) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const [users, invites] = await Promise.all([
    prisma.user.findMany({ orderBy: [{ role: "asc" }, { name: "asc" }] }),
    prisma.invite.findMany({ where: { usedAt: null }, orderBy: { createdAt: "desc" } }),
  ]);
  const h = await headers();
  const origin = process.env.APP_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const newInvite = sp.invite ? invites.find((i) => i.token === sp.invite) : null;
  return (
    <div className="space-y-4">
      <AdminNav active="/admin/users" msg={sp.msg} />
      {newInvite && (
        <div className="card border-green-300 bg-green-50 text-sm" data-testid="invite-link-box">
          <p className="mb-2">Приглашение для {newInvite.name} готово. Скопируйте ссылку и отправьте её мастеру. Ссылка действует 14 дней.</p>
          <input readOnly className="input" value={`${origin}/invite/${newInvite.token}`} data-testid="invite-link" />
        </div>
      )}
      <section className="card">
        <h2 className="mb-2">Пригласить мастера</h2>
        <form action={createInvite} className="grid gap-2 sm:grid-cols-4">
          <input name="name" className="input" placeholder="ФИО" required data-testid="invite-name" />
          <input name="email" type="email" className="input" placeholder="Электронная почта" required data-testid="invite-email" />
          <select name="role" className="input"><option value="MASTER">Мастер</option><option value="ADMIN">Администратор</option></select>
          <button className="btn-primary" data-testid="invite-create">Создать приглашение</button>
        </form>
      </section>
      <section className="card overflow-x-auto">
        <h2 className="mb-2">Пользователи</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-slate-500"><tr><th className="p-2">Имя</th><th className="p-2">Почта</th><th className="p-2">Роль</th><th className="p-2">Доступ</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-slate-100" data-testid="user-row">
                <td className="p-2">{u.name}</td>
                <td className="p-2">{u.email}</td>
                <td className="p-2">
                  {u.id === me.id ? "администратор (вы)" : (
                    <form action={setUserRole} className="flex gap-1">
                      <input type="hidden" name="id" value={u.id} />
                      <select name="role" defaultValue={u.role} className="input w-auto py-1"><option value="MASTER">мастер</option><option value="ADMIN">администратор</option></select>
                      <button className="btn py-1">Сменить</button>
                    </form>
                  )}
                </td>
                <td className="p-2">
                  {u.id !== me.id && (
                    <form action={setUserBlocked}>
                      <input type="hidden" name="id" value={u.id} />
                      <input type="hidden" name="blocked" value={u.blocked ? "0" : "1"} />
                      <button className={u.blocked ? "btn py-1" : "btn-danger py-1"}>{u.blocked ? "Разблокировать" : "Заблокировать"}</button>
                    </form>
                  )}
                  {u.blocked && <span className="badge ml-1">заблокирован</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {invites.length > 0 && (
        <section className="card text-sm">
          <h2 className="mb-2">Неиспользованные приглашения</h2>
          <ul className="space-y-1">
            {invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-2">
                {i.name}, {i.email}, до {fmtDate(i.expiresAt)}
                <a className="link" href={`/admin/users?invite=${i.token}`}>показать ссылку</a>
                <form action={revokeInvite}><input type="hidden" name="id" value={i.id} /><button className="text-red-700 underline">отозвать</button></form>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
