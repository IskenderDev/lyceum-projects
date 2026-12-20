"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function FileUpload({ projectId, maxMb }: { projectId: string; maxMb: number }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const onChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > maxMb * 1024 * 1024) {
      setMsg(`Файл больше ${maxMb} МБ. Уменьшите его или добавьте ссылкой.`);
      return;
    }
    setBusy(true);
    const fd = new FormData();
    fd.append("file", file);
    const r = await fetch(`/api/projects/${projectId}/files`, { method: "POST", body: fd });
    setBusy(false);
    setMsg(r.ok ? "Файл загружен" : (await r.json().catch(() => ({}))).error || "Не удалось загрузить файл");
    e.target.value = "";
    router.refresh();
  };
  return (
    <div className="mt-3 text-sm">
      <label className="btn cursor-pointer">
        {busy ? "Загружаю…" : `Добавить файл (до ${maxMb} МБ)`}
        <input type="file" className="hidden" onChange={onChange} disabled={busy} />
      </label>
      {msg && <span className="ml-2 text-slate-600">{msg}</span>}
    </div>
  );
}
