"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Dictionaries } from "@/lib/dictionaries";
import type { ProjectFormData, FormStudent, NewStudent } from "@/app/projects/save";
import { saveProject, saveDraft, discardDraft } from "@/app/projects/save";
import {
  projectTypeLabel, projectStatusLabel, resultKindLabel, studentRoleLabel, lyceumStatusLabel, afterStatusLabel,
} from "@/lib/labels";

type Props = {
  projectId: string | null;
  initial: ProjectFormData;
  draft: { data: ProjectFormData; updatedAt: string } | null;
  dict: Dictionaries;
  aiEnabled: boolean;
  isAdmin: boolean;
  viewerId: string;
};

const STEPS = ["О проекте", "Тематики и аудитория", "Студенты"];
const STEP_OF_FIELD = (f: string) =>
  f.startsWith("students") ? 2 : ["topicIds", "audienceIds", "keywords", "technologies"].includes(f) ? 1 : 0;

const emptyStudent = (): NewStudent => ({
  lastName: "", firstName: "", middleName: "", group: "", gradYear: "", lyceumStatus: "STUDYING", afterStatus: "IN_LYCEUM",
  afterPlace: "", phone: "", telegram: "", email: "", consent: false, consentByParent: true,
});

function Err({ msg, id }: { msg?: string; id?: string }) {
  return msg ? <p className="err" role="alert" data-testid={id ? `err-${id}` : undefined}>{msg}</p> : null;
}

function TagInput({ label, kind, value, onChange, testId }: { label: string; kind: "KEYWORD" | "TECH"; value: string[]; onChange: (v: string[]) => void; testId: string }) {
  const [text, setText] = useState("");
  const [sugg, setSugg] = useState<string[]>([]);
  useEffect(() => {
    const t = setTimeout(async () => {
      if (!text.trim()) return setSugg([]);
      const r = await fetch(`/api/tags/suggest?kind=${kind}&q=${encodeURIComponent(text)}`);
      if (r.ok) setSugg(((await r.json()) as string[]).filter((s) => !value.includes(s)));
    }, 200);
    return () => clearTimeout(t);
  }, [text, kind, value]);
  const add = (t: string) => {
    const v = t.trim();
    if (v && !value.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...value, v]);
    setText("");
    setSugg([]);
  };
  return (
    <div>
      <span className="label">{label}</span>
      <div className="mb-2 flex flex-wrap gap-1">
        {value.map((t) => (
          <span key={t} className="chip">
            {t}
            <button type="button" aria-label={`Убрать ${t}`} onClick={() => onChange(value.filter((x) => x !== t))}>×</button>
          </span>
        ))}
      </div>
      <div className="relative">
        <input
          className="input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add(text);
            }
          }}
          placeholder="Начните вводить и нажмите Enter"
          data-testid={testId}
        />
        {sugg.length > 0 && (
          <ul className="absolute z-10 mt-1 w-full rounded-lg border border-slate-200 bg-white shadow">
            {sugg.map((s) => (
              <li key={s}>
                <button type="button" className="block w-full px-3 py-1.5 text-left text-sm hover:bg-slate-50" onClick={() => add(s)}>{s}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function StudentPicker({ onPick, onNew }: { onPick: (s: { id: string; name: string }) => void; onNew: (name: string) => void }) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<{ id: string; name: string; group: string; gradYear: number; status: string }[]>([]);
  const [searched, setSearched] = useState(false);
  useEffect(() => {
    const t = setTimeout(async () => {
      if (q.trim().length < 2) {
        setItems([]);
        setSearched(false);
        return;
      }
      const r = await fetch(`/api/students/search?q=${encodeURIComponent(q)}`);
      if (r.ok) setItems(await r.json());
      setSearched(true);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="card border-dashed">
      <label className="label" htmlFor="student-search">Добавить студента: начните вводить фамилию</label>
      <input id="student-search" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Например: Садыков" data-testid="student-search" />
      {items.length > 0 && (
        <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200" data-testid="student-suggestions">
          {items.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                className="flex w-full flex-wrap justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50"
                onClick={() => {
                  onPick({ id: s.id, name: s.name });
                  setQ("");
                }}
                data-testid="student-suggestion"
              >
                <span className="font-medium">{s.name}</span>
                <span className="text-slate-500">{s.group}, выпуск {s.gradYear}, {s.status.toLowerCase()}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {searched && (
        <p className="mt-2 text-sm text-slate-600">
          {items.length ? "Нет нужного студента в списке? " : "Такого студента в базе нет. "}
          <button type="button" className="text-brand-700 underline" onClick={() => { onNew(q); setQ(""); }} data-testid="student-create-new">
            Создать нового студента
          </button>
        </p>
      )}
    </div>
  );
}

export default function ProjectForm({ projectId, initial, draft, dict, aiEnabled, isAdmin, viewerId }: Props) {
  const router = useRouter();
  const [d, setD] = useState<ProjectFormData>(initial);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [draftInfo, setDraftInfo] = useState<string>("");
  const [offerDraft, setOfferDraft] = useState(draft);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMsg, setAiMsg] = useState("");
  const [aiSugg, setAiSugg] = useState<{ topicIds: string[]; audienceIds: string[]; keywords: string[] } | null>(null);
  const dirty = useRef(false);

  const set = <K extends keyof ProjectFormData>(k: K, v: ProjectFormData[K]) => {
    dirty.current = true;
    setD((x) => ({ ...x, [k]: v }));
  };

  // Автосохранение черновика
  useEffect(() => {
    if (!dirty.current) return;
    const t = setTimeout(async () => {
      const r = await saveDraft(projectId, d);
      setDraftInfo(`Черновик сохранён в ${new Date(r.savedAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}`);
    }, 1500);
    return () => clearTimeout(t);
  }, [d, projectId]);

  const toggleIn = (k: "topicIds" | "audienceIds" | "masterIds", id: string) =>
    set(k, d[k].includes(id) ? d[k].filter((x) => x !== id) : [...d[k], id]);

  const setStudent = (i: number, s: FormStudent) => set("students", d.students.map((x, j) => (j === i ? s : x)));
  const setNew = (i: number, patch: Partial<NewStudent>) => {
    const s = d.students[i];
    setStudent(i, { ...s, new: { ...(s.new ?? emptyStudent()), ...patch } });
  };

  const submit = async () => {
    setSaving(true);
    const r = await saveProject(projectId, d);
    setSaving(false);
    if (r.ok) {
      router.push(`/projects/${r.id}`);
      router.refresh();
      return;
    }
    setErrors(r.errors);
    const first = Object.keys(r.errors)[0];
    if (first && first !== "form") setStep(STEP_OF_FIELD(first));
  };

  const askAi = async () => {
    setAiBusy(true);
    setAiMsg("");
    const r = await fetch("/api/ai/suggest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: d.title, summary: d.summary }) });
    setAiBusy(false);
    if (!r.ok) {
      setAiMsg("Подсказки сейчас недоступны, выберите вручную.");
      return;
    }
    setAiSugg(await r.json());
  };

  const applyAi = () => {
    if (!aiSugg) return;
    dirty.current = true;
    setD((x) => ({
      ...x,
      topicIds: [...new Set([...x.topicIds, ...aiSugg.topicIds])],
      audienceIds: [...new Set([...x.audienceIds, ...aiSugg.audienceIds])],
      keywords: [...new Set([...x.keywords, ...aiSugg.keywords])],
    }));
    setAiSugg(null);
    setAiMsg("Подсказки добавлены. Уберите лишнее, если нужно.");
  };

  const needsEvent = d.type === "HACKATHON" || d.type === "CONTEST";

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-1">{projectId ? "Изменение проекта" : "Новый проект"}</h1>
      <p className="muted mb-4">Поля со звёздочкой обязательны. {draftInfo && <span data-testid="draft-info">{draftInfo}.</span>}</p>

      {offerDraft && (
        <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm">
          Есть несохранённый черновик от {new Date(offerDraft.updatedAt).toLocaleString("ru-RU")}.{" "}
          <button className="text-brand-700 underline" onClick={() => { setD(offerDraft.data); setOfferDraft(null); }}>Продолжить черновик</button>{" "}
          или{" "}
          <button className="text-brand-700 underline" onClick={async () => { await discardDraft(projectId); setOfferDraft(null); }}>начать заново</button>
        </div>
      )}

      <ol className="mb-4 flex flex-wrap gap-2 text-sm" aria-label="Шаги">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              type="button"
              onClick={() => setStep(i)}
              className={`rounded-full px-3 py-1 ${i === step ? "bg-brand-600 text-white" : "bg-white text-slate-700 ring-1 ring-slate-300"}`}
              data-testid={`step-${i + 1}`}
            >
              {i + 1}. {s}
            </button>
          </li>
        ))}
      </ol>
      {errors.form && <p className="err mb-3">{errors.form}</p>}
      {Object.keys(errors).length > 0 && !errors.form && (
        <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-800" data-testid="form-errors">Проверьте поля, отмеченные красным.</p>
      )}

      <div className="card space-y-4">
        {step === 0 && (
          <>
            <div>
              <label className="label" htmlFor="title">Название проекта *</label>
              <input id="title" className="input" value={d.title} onChange={(e) => set("title", e.target.value)} data-testid="f-title" />
              <Err msg={errors.title} id="title" />
            </div>
            <div>
              <label className="label" htmlFor="summary">Краткое описание * <span className="font-normal text-slate-500">— какую проблему решает и как ({d.summary.length}/1000)</span></label>
              <textarea id="summary" className="input min-h-32" maxLength={1200} value={d.summary} onChange={(e) => set("summary", e.target.value)} data-testid="f-summary" />
              <Err msg={errors.summary} id="summary" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="type">Тип *</label>
                <select id="type" className="input" value={d.type} onChange={(e) => set("type", e.target.value as ProjectFormData["type"])} data-testid="f-type">
                  <option value="">— выберите —</option>
                  {Object.entries(projectTypeLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <Err msg={errors.type} id="type" />
              </div>
              <div>
                <label className="label" htmlFor="kind">Вид продукта *</label>
                <select id="kind" className="input" value={d.productKindId} onChange={(e) => set("productKindId", e.target.value)} data-testid="f-kind">
                  <option value="">— выберите —</option>
                  {dict.kinds.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
                </select>
                <Err msg={errors.productKindId} id="productKindId" />
              </div>
              <div>
                <label className="label" htmlFor="year">Учебный год *</label>
                <select id="year" className="input" value={d.yearId} onChange={(e) => set("yearId", e.target.value)} data-testid="f-year">
                  <option value="">— выберите —</option>
                  {dict.years.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}
                </select>
                <Err msg={errors.yearId} id="yearId" />
              </div>
              <div>
                <label className="label" htmlFor="status">Статус проекта *</label>
                <select id="status" className="input" value={d.status} onChange={(e) => set("status", e.target.value as ProjectFormData["status"])} data-testid="f-status">
                  <option value="">— выберите —</option>
                  {Object.entries(projectStatusLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <Err msg={errors.status} id="status" />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="event">Мероприятие {needsEvent ? "*" : "(если было)"}</label>
                <select id="event" className="input" value={d.eventId} onChange={(e) => set("eventId", e.target.value)} data-testid="f-event">
                  <option value="">— не выбрано —</option>
                  {dict.events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
                </select>
                <Err msg={errors.eventId} id="eventId" />
              </div>
              <div>
                <label className="label" htmlFor="result">Результат</label>
                <select id="result" className="input" value={d.resultKind} onChange={(e) => set("resultKind", e.target.value as ProjectFormData["resultKind"])}>
                  <option value="">— нет —</option>
                  {Object.entries(resultKindLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="resultText">Результат подробнее</label>
                <input id="resultText" className="input" value={d.resultText} onChange={(e) => set("resultText", e.target.value)} placeholder="Например: оценка «отлично»" />
              </div>
              <div>
                <label className="label" htmlFor="ind">Отрасль (если привыкли к этим словам)</label>
                <select id="ind" className="input" value={d.industryId} onChange={(e) => set("industryId", e.target.value)}>
                  <option value="">— не выбрано —</option>
                  {dict.industries.map((i) => <option key={i.id} value={i.id}>{i.name}{i.hint ? ` — ${i.hint}` : ""}</option>)}
                </select>
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={d.isPublic} onChange={(e) => set("isPublic", e.target.checked)} />
                  Можно показывать в открытом каталоге
                </label>
              </div>
            </div>
            <div>
              <span className="label">Ссылки (GitHub, демо, презентация, видео)</span>
              {d.links.map((l, i) => (
                <div key={i} className="mb-2">
                  <div className="flex gap-2">
                    <input className="input" value={l} onChange={(e) => set("links", d.links.map((x, j) => (j === i ? e.target.value : x)))} placeholder="https://" />
                    <button type="button" className="btn" onClick={() => set("links", d.links.filter((_, j) => j !== i))}>Убрать</button>
                  </div>
                  <Err msg={errors[`links.${i}`]} />
                </div>
              ))}
              <button type="button" className="btn" onClick={() => set("links", [...d.links, ""])}>+ Ссылка</button>
            </div>
            <div>
              <span className="label">Мастер-руководитель *</span>
              <div className="flex flex-wrap gap-3 text-sm">
                {dict.masters.map((m) => (
                  <label key={m.id} className="flex items-center gap-2">
                    <input type="checkbox" checked={d.masterIds.includes(m.id)} disabled={!isAdmin && m.id === viewerId && !projectId} onChange={() => toggleIn("masterIds", m.id)} />
                    {m.name}
                  </label>
                ))}
              </div>
              <Err msg={errors.masterIds} id="masterIds" />
            </div>
          </>
        )}

        {step === 1 && (
          <>
            {aiEnabled && (
              <div className="rounded-lg bg-green-50 p-3 text-sm">
                <button type="button" className="btn" disabled={aiBusy || !d.summary.trim()} onClick={askAi} data-testid="ai-suggest">
                  {aiBusy ? "Думаю…" : "Подобрать тематики и слова по описанию"}
                </button>
                {aiMsg && <span className="ml-2">{aiMsg}</span>}
                {aiSugg && (
                  <div className="mt-2" data-testid="ai-suggestions">
                    <p>ИИ предлагает:</p>
                    <p>Тематики: {aiSugg.topicIds.map((id) => dict.topics.find((t) => t.id === id)?.name).join(", ") || "—"}</p>
                    <p>Для кого: {aiSugg.audienceIds.map((id) => dict.audiences.find((t) => t.id === id)?.name).join(", ") || "—"}</p>
                    <p>Ключевые слова: {aiSugg.keywords.join(", ") || "—"}</p>
                    <div className="mt-2 flex gap-2">
                      <button type="button" className="btn-primary" onClick={applyAi}>Принять</button>
                      <button type="button" className="btn" onClick={() => setAiSugg(null)}>Не нужно</button>
                    </div>
                  </div>
                )}
              </div>
            )}
            <fieldset>
              <legend className="label">Тематики * <span className="font-normal text-slate-500">— главный фильтр для запросов министерства</span></legend>
              <div className="grid gap-1 sm:grid-cols-2">
                {dict.topics.map((t) => (
                  <label key={t.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={d.topicIds.includes(t.id)} onChange={() => toggleIn("topicIds", t.id)} data-testid={`f-topic-${t.name}`} />
                    {t.name}
                  </label>
                ))}
              </div>
              <Err msg={errors.topicIds} id="topicIds" />
            </fieldset>
            <fieldset>
              <legend className="label">Для кого проект *</legend>
              <div className="grid gap-1 sm:grid-cols-3">
                {dict.audiences.map((a) => (
                  <label key={a.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={d.audienceIds.includes(a.id)} onChange={() => toggleIn("audienceIds", a.id)} data-testid={`f-aud-${a.name}`} />
                    {a.name}
                  </label>
                ))}
              </div>
              <Err msg={errors.audienceIds} id="audienceIds" />
            </fieldset>
            <TagInput label="Ключевые слова (например: корма, коровы, слабовидящие)" kind="KEYWORD" value={d.keywords} onChange={(v) => set("keywords", v)} testId="f-keywords" />
            <TagInput label="Технологии (Python, React, Arduino…)" kind="TECH" value={d.technologies} onChange={(v) => set("technologies", v)} testId="f-tech" />
          </>
        )}

        {step === 2 && (
          <>
            <ul className="space-y-3" data-testid="form-students">
              {d.students.map((s, i) => (
                <li key={i} className="rounded-lg border border-slate-200 p-3" data-testid="form-student">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{s.studentId ? s.label : "Новый студент"}</span>
                    {s.studentId && <span className="badge">из базы</span>}
                    <select className="input w-auto" value={s.role} onChange={(e) => setStudent(i, { ...s, role: e.target.value as FormStudent["role"] })} aria-label="Роль">
                      {Object.entries(studentRoleLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                    <button type="button" className="ml-auto text-sm text-red-700 underline" onClick={() => set("students", d.students.filter((_, j) => j !== i))}>Убрать</button>
                  </div>
                  {!s.studentId && s.new && (
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      {(["lastName", "firstName", "middleName"] as const).map((f) => (
                        <div key={f}>
                          <label className="label">{f === "lastName" ? "Фамилия *" : f === "firstName" ? "Имя *" : "Отчество"}</label>
                          <input className="input" value={s.new![f] ?? ""} onChange={(e) => setNew(i, { [f]: e.target.value })} data-testid={`ns-${f}`} />
                          <Err msg={errors[`students.${i}.${f}`]} id={`students.${i}.${f}`} />
                        </div>
                      ))}
                      <div>
                        <label className="label">Группа *</label>
                        <input className="input" value={s.new.group} onChange={(e) => setNew(i, { group: e.target.value })} placeholder="11М" data-testid="ns-group" />
                        <Err msg={errors[`students.${i}.group`]} />
                      </div>
                      <div>
                        <label className="label">Год выпуска *</label>
                        <input className="input" inputMode="numeric" value={String(s.new.gradYear)} onChange={(e) => setNew(i, { gradYear: e.target.value })} placeholder="2027" data-testid="ns-gradYear" />
                        <Err msg={errors[`students.${i}.gradYear`]} />
                      </div>
                      <div>
                        <label className="label">Статус в лицее *</label>
                        <select className="input" value={s.new.lyceumStatus} onChange={(e) => setNew(i, { lyceumStatus: e.target.value as NewStudent["lyceumStatus"] })}>
                          {Object.entries(lyceumStatusLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="label">После лицея *</label>
                        <select className="input" value={s.new.afterStatus} onChange={(e) => setNew(i, { afterStatus: e.target.value as NewStudent["afterStatus"] })}>
                          {Object.entries(afterStatusLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="label">Где именно (вуз, компания, страна)</label>
                        <input className="input" value={s.new.afterPlace ?? ""} onChange={(e) => setNew(i, { afterPlace: e.target.value })} />
                      </div>
                      <div>
                        <label className="label">Телефон</label>
                        <input className="input" value={s.new.phone ?? ""} onChange={(e) => setNew(i, { phone: e.target.value })} data-testid="ns-phone" />
                      </div>
                      <div>
                        <label className="label">Telegram</label>
                        <input className="input" value={s.new.telegram ?? ""} onChange={(e) => setNew(i, { telegram: e.target.value })} />
                      </div>
                      <div>
                        <label className="label">E-mail</label>
                        <input className="input" value={s.new.email ?? ""} onChange={(e) => setNew(i, { email: e.target.value })} />
                        <Err msg={errors[`students.${i}.email`]} />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="flex items-start gap-2 text-sm">
                          <input type="checkbox" className="mt-0.5" checked={s.new.consent} onChange={(e) => setNew(i, { consent: e.target.checked })} data-testid="ns-consent" />
                          Есть согласие на обработку персональных данных *
                        </label>
                        <label className="mt-1 flex items-start gap-2 text-sm">
                          <input type="checkbox" className="mt-0.5" checked={s.new.consentByParent} onChange={(e) => setNew(i, { consentByParent: e.target.checked })} />
                          Студент несовершеннолетний, согласие дал родитель
                        </label>
                        <Err msg={errors[`students.${i}.consent`]} id={`students.${i}.consent`} />
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <StudentPicker
              onPick={(st) => {
                if (d.students.some((x) => x.studentId === st.id)) return;
                set("students", [...d.students, { studentId: st.id, label: st.name, role: d.students.length ? "DEVELOPER" : "CAPTAIN" }]);
              }}
              onNew={(name) => {
                const [lastName = "", firstName = "", middleName = ""] = name.trim().split(/\s+/);
                set("students", [...d.students, { role: d.students.length ? "DEVELOPER" : "CAPTAIN", new: { ...emptyStudent(), lastName, firstName, middleName } }]);
              }}
            />
          </>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {step > 0 && <button type="button" className="btn" onClick={() => setStep(step - 1)}>← Назад</button>}
        {step < 2 && <button type="button" className="btn-primary" onClick={() => setStep(step + 1)} data-testid="next-step">Дальше →</button>}
        <button type="button" className={step === 2 ? "btn-primary" : "btn"} disabled={saving} onClick={submit} data-testid="save-project">
          {saving ? "Сохраняю…" : "Сохранить проект"}
        </button>
        <button type="button" className="btn" onClick={() => router.back()}>Отмена</button>
      </div>
    </div>
  );
}
