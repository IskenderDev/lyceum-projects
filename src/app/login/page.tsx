import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { signIn } from "@/lib/auth";
import { getViewer } from "@/lib/access";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string; registered?: string }> }) {
  if (await getViewer()) redirect("/");
  const sp = await searchParams;
  async function login(formData: FormData) {
    "use server";
    try {
      await signIn("credentials", {
        email: formData.get("email"),
        password: formData.get("password"),
        redirectTo: String(formData.get("next") || "/"),
      });
    } catch (e) {
      if (e instanceof AuthError) redirect("/login?error=1");
      throw e;
    }
  }
  return (
    <div className="mx-auto mt-10 max-w-sm">
      <div className="card">
        <p className="mb-2 text-sm font-semibold text-brand-700">Мастерская 99</p>
        <h1 className="mb-1">Вход</h1>
        <p className="muted mb-4">Реестр проектов студентов лицея. Доступ выдаёт администратор.</p>
        <form action={login} className="space-y-3">
          <input type="hidden" name="next" value={sp.next ?? "/"} />
          <div>
            <label className="label" htmlFor="email">Электронная почта</label>
            <input className="input" id="email" name="email" type="email" required autoComplete="username" />
          </div>
          <div>
            <label className="label" htmlFor="password">Пароль</label>
            <input className="input" id="password" name="password" type="password" required autoComplete="current-password" />
          </div>
          {sp.registered && <p className="rounded-lg bg-green-50 p-2 text-sm">Учётная запись создана. Войдите с вашей почтой и паролем.</p>}
          {sp.error && <p className="err">Неверная почта или пароль, либо доступ заблокирован.</p>}
          <button className="btn-primary w-full" type="submit">Войти</button>
        </form>
      </div>
    </div>
  );
}
