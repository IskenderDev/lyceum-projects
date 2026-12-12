import { requireViewer } from "@/lib/access";
import { loadExport } from "@/lib/exportData";
import PrintDocument from "@/components/PrintDocument";
import AutoPrint from "@/components/AutoPrint";

export const dynamic = "force-dynamic";

export default async function PrintSelection({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireViewer();
  const raw = await searchParams;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(raw)) for (const x of Array.isArray(v) ? v : v === undefined ? [] : [v]) sp.append(k, x);
  const d = await loadExport(sp, viewer);
  return (
    <>
      <p className="mb-3 text-sm text-slate-600 print:hidden">Это вид для печати. Нажмите Ctrl+P (на телефоне: меню браузера, «Печать»).</p>
      <PrintDocument d={d} />
      {sp.get("autoprint") === "1" && <AutoPrint />}
    </>
  );
}
