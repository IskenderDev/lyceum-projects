"use client";
import { useState } from "react";

type Row = { row: number; title: string; messages: string[] };
type Report = { created: number; errors: Row[]; warnings?: Row[]; addedToDictionaries: string[] };

export default function ImportForm() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [rep, setRep] = useState<Report | null>(null);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setErr(""); setRep(null);
        const r = await fetch("/api/admin/import", { method: "POST", body: new FormData(e.currentTarget) });
        const j = await r.json();
        setBusy(false);
        if (!r.ok) setErr(j.error ?? "Ошибка загрузки");
        else setRep(j);
      }}
    >
      <input type="file" name="file" accept=".json,.xlsx" required className="block" data-testid="import-file" />
      <button className="btn-primary" disabled={busy} data-testid="import-submit">{busy ? "Загружаю…" : "Загрузить"}</button>
      {err && <p className="err">{err}</p>}
      {rep && (
        <div className="rounded-lg bg-slate-50 p-3" data-testid="import-report">
          <p>Добавлено проектов: <b>{rep.created}</b>. С ошибками: <b>{rep.errors.length}</b>.</p>
          {rep.addedToDictionaries.length > 0 && <p className="mt-1">Добавлено в справочники: {rep.addedToDictionaries.join("; ")}</p>}
          {rep.errors.length > 0 && (
            <ul className="mt-2 list-disc pl-5">
              {rep.errors.map((x) => <li key={x.row}>Строка {x.row} «{x.title}»: {x.messages.join(" ")}</li>)}
            </ul>
          )}
          {rep.warnings && rep.warnings.length > 0 && (
            <>
              <p className="mt-2">Добавлены, но проверьте значения:</p>
              <ul className="mt-1 list-disc pl-5">
                {rep.warnings.map((x) => <li key={x.row}>Строка {x.row} «{x.title}»: {x.messages.join(" ")}</li>)}
              </ul>
            </>
          )}
        </div>
      )}
    </form>
  );
}
