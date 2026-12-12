import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireViewer } from "@/lib/access";
import { fmtDate } from "@/lib/labels";
import DeleteSelectionButton from "@/components/DeleteSelectionButton";

export const dynamic = "force-dynamic";

export default async function SelectionsPage() {
  const viewer = await requireViewer();
  const rows = await prisma.savedSelection.findMany({ orderBy: { createdAt: "desc" }, include: { createdBy: { select: { name: true } } } });
  return (
    <div className="space-y-4">
      <h1>Сохранённые подборки</h1>
      <p className="muted">Подборка запоминает фильтры. Откройте её, и список соберётся заново с новыми проектами. Подборки видят все мастера.</p>
      <ul className="space-y-2">
        {rows.map((s) => (
          <li key={s.id} className="card flex flex-wrap items-center gap-3 py-3">
            <Link className="link font-medium" href={`/?${s.query}`} data-testid="selection-open">{s.name}</Link>
            <span className="text-sm text-slate-500">{s.createdBy.name}, {fmtDate(s.createdAt)}</span>
            {(viewer.role === "ADMIN" || s.createdById === viewer.id) && <DeleteSelectionButton id={s.id} />}
          </li>
        ))}
        {!rows.length && <li className="card">Подборок пока нет. На странице проектов выберите фильтры и нажмите «Сохранить подборку».</li>}
      </ul>
    </div>
  );
}
