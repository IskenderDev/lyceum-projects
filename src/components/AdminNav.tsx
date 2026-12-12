import Link from "next/link";
export default function AdminNav({ active, msg }: { active: string; msg?: string }) {
  const items = [
    ["/admin", "Обзор и резервные копии"],
    ["/admin/users", "Пользователи"],
    ["/admin/dictionaries", "Справочники"],
    ["/admin/import", "Импорт"],
  ];
  return (
    <div className="mb-4 space-y-3">
      <h1>Администрирование</h1>
      <nav className="flex flex-wrap gap-2 text-sm">
        {items.map(([href, label]) => (
          <Link key={href} href={href} className={`rounded-full px-3 py-1 ${active === href ? "bg-brand-600 text-white" : "bg-white ring-1 ring-slate-300"}`}>{label}</Link>
        ))}
      </nav>
      {msg && <p className="rounded-lg bg-blue-50 p-3 text-sm" role="status" data-testid="admin-msg">{msg}</p>}
    </div>
  );
}
