import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { getViewer } from "@/lib/access";
import { signOut } from "@/lib/auth";

export const metadata: Metadata = {
  title: { default: "Мастерская 99", template: "%s · Мастерская 99" },
  description: "Реестр студенческих проектов Лицея ИТ № 99",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  return (
    <html lang="ru">
      <body>
        {viewer && (
          <header className="border-b border-slate-200 bg-white print:hidden">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
              <Link href="/" className="text-base font-semibold text-brand-700">Мастерская 99</Link>
              <nav className="flex flex-wrap gap-3 text-sm">
                <Link href="/" className="hover:text-brand-700">Проекты</Link>
                <Link href="/students" className="hover:text-brand-700">Студенты</Link>
                <Link href="/selections" className="hover:text-brand-700">Подборки</Link>
                {viewer.role === "ADMIN" && <Link href="/admin" className="hover:text-brand-700">Администрирование</Link>}
              </nav>
              <div className="ml-auto flex items-center gap-3 text-sm">
                <span className="text-slate-600" data-testid="current-user">
                  {viewer.name} · {viewer.role === "ADMIN" ? "администратор" : "мастер"}
                </span>
                <form
                  action={async () => {
                    "use server";
                    await signOut({ redirectTo: "/login" });
                  }}
                >
                  <button className="text-slate-600 underline-offset-2 hover:underline">Выйти</button>
                </form>
              </div>
            </div>
          </header>
        )}
        <main className="mx-auto max-w-7xl px-3 py-4 sm:px-4 sm:py-6">{children}</main>
      </body>
    </html>
  );
}
