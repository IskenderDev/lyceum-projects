"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { updateStudentStatus, updateStudentInfo } from "@/app/students/actions";
import { lyceumStatusLabel, afterStatusLabel } from "@/lib/labels";

type Info = { lastName: string; firstName: string; middleName: string; group: string; gradYear: string; phone: string; telegram: string; email: string; consent: boolean; consentByParent: boolean };

export default function StudentEditor({ id, status, info }: { id: string; status: { lyceumStatus: string; afterStatus: string; afterPlace: string }; info: Info }) {
  const router = useRouter();
  const [st, setSt] = useState(status);
  const [inf, setInf] = useState(info);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [openInfo, setOpenInfo] = useState(false);

  const saveStatus = async () => {
    setErr(""); setMsg("");
    const r = await updateStudentStatus(id, st);
    if (r.ok) { setMsg("Статус сохранён."); router.refresh(); } else setErr(r.error);
  };
  const saveInfo = async () => {
    setErr(""); setMsg("");
    const r = await updateStudentInfo(id, inf);
    if (r.ok) { setMsg("Данные сохранены."); setOpenInfo(false); router.refresh(); } else setErr(r.error);
  };

  return (
    <section className="card space-y-3">
      <h2>Обновить статус</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="st-l">В лицее</label>
          <select id="st-l" className="input" value={st.lyceumStatus} onChange={(e) => setSt({ ...st, lyceumStatus: e.target.value })} data-testid="st-lyceum">
            {Object.entries(lyceumStatusLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="st-a">После лицея</label>
          <select id="st-a" className="input" value={st.afterStatus} onChange={(e) => setSt({ ...st, afterStatus: e.target.value })} data-testid="st-after">
            {Object.entries(afterStatusLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="st-p">Где (вуз, компания)</label>
          <input id="st-p" className="input" value={st.afterPlace} onChange={(e) => setSt({ ...st, afterPlace: e.target.value })} data-testid="st-place" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" onClick={saveStatus} data-testid="save-status">Сохранить статус</button>
        <button className="btn" onClick={() => setOpenInfo(!openInfo)}>Изменить ФИО и контакты</button>
      </div>
      {openInfo && (
        <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3">
          {([
            ["lastName", "Фамилия"], ["firstName", "Имя"], ["middleName", "Отчество"], ["group", "Группа"], ["gradYear", "Год выпуска"],
            ["phone", "Телефон"], ["telegram", "Telegram"], ["email", "E-mail"],
          ] as const).map(([k, l]) => (
            <div key={k}>
              <label className="label">{l}</label>
              <input className="input" value={inf[k]} onChange={(e) => setInf({ ...inf, [k]: e.target.value })} />
            </div>
          ))}
          <label className="flex items-center gap-2 text-sm sm:col-span-3">
            <input type="checkbox" checked={inf.consent} onChange={(e) => setInf({ ...inf, consent: e.target.checked })} /> Есть согласие на обработку данных
          </label>
          <label className="flex items-center gap-2 text-sm sm:col-span-3">
            <input type="checkbox" checked={inf.consentByParent} onChange={(e) => setInf({ ...inf, consentByParent: e.target.checked })} /> Согласие дал родитель
          </label>
          <div><button className="btn-primary" onClick={saveInfo}>Сохранить данные</button></div>
        </div>
      )}
      {msg && <p className="text-sm text-green-700" data-testid="student-msg">{msg}</p>}
      {err && <p className="err">{err}</p>}
    </section>
  );
}
