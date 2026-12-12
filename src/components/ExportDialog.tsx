"use client";

import { useState } from "react";

type Props = {
  onClose: () => void;
  /** Строка запроса текущих фильтров или выбранных проектов */
  query: string;
  count: number;
  defaultTitle: string;
  isAdmin: boolean;
  /** Для одной карточки проекта */
  projectId?: string;
};

export default function ExportDialog({ onClose, query, count, defaultTitle, isAdmin, projectId }: Props) {
  const [view, setView] = useState<"cards" | "table">(projectId ? "cards" : "table");
  const [contacts, setContacts] = useState(false);
  const [title, setTitle] = useState(defaultTitle);
  const [group, setGroup] = useState<"topic" | "year" | "none">("topic");

  const opts = new URLSearchParams(query);
  if (projectId) opts.set("ids", projectId);
  opts.set("view", projectId ? "cards" : view);
  opts.set("contacts", contacts ? "1" : "0");
  opts.set("group", group);
  opts.set("title", title);
  const href = (format: string) => `/api/export?${opts.toString()}&format=${format}`;
  const printHref = `/print/selection?${opts.toString()}&autoprint=1`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-2 sm:items-center" role="dialog" aria-modal="true" aria-label="Печать и выгрузка">
      <div className="w-full max-w-lg rounded-xl bg-white p-4 shadow-xl" data-testid="export-dialog">
        <div className="mb-3 flex items-center justify-between">
          <h2>Печать и выгрузка</h2>
          <button onClick={onClose} aria-label="Закрыть" className="text-2xl leading-none text-slate-500">×</button>
        </div>
        <p className="muted mb-3">{projectId ? "Карточка одного проекта." : `Проектов в выгрузке: ${count}.`}</p>
        <div className="space-y-3">
          {!projectId && (
            <>
              <div>
                <label className="label" htmlFor="ex-title">Заголовок документа</label>
                <input id="ex-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} data-testid="export-title" />
              </div>
              <div>
                <span className="label">Вид</span>
                <div className="flex gap-4 text-sm">
                  <label className="flex items-center gap-2"><input type="radio" checked={view === "table"} onChange={() => setView("table")} data-testid="export-view-table" /> Таблицей (альбомный лист)</label>
                  <label className="flex items-center gap-2"><input type="radio" checked={view === "cards"} onChange={() => setView("cards")} data-testid="export-view-cards" /> Карточками</label>
                </div>
              </div>
              <div>
                <label className="label" htmlFor="ex-group">Группировка</label>
                <select id="ex-group" className="input" value={group} onChange={(e) => setGroup(e.target.value as typeof group)} data-testid="export-group">
                  <option value="topic">По тематике</option>
                  <option value="year">По учебному году</option>
                  <option value="none">Без группировки</option>
                </select>
              </div>
            </>
          )}
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5" checked={contacts} onChange={(e) => setContacts(e.target.checked)} data-testid="export-contacts" />
            <span>
              Включить контакты студентов
              <span className="block text-slate-500">Попадут только контакты тех студентов, которые вам доступны.</span>
            </span>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <a className="btn" href={printHref} target="_blank" rel="noreferrer" data-testid="export-print">Печать</a>
          <a className="btn-primary" href={href("pdf")} data-testid="export-pdf">Скачать PDF</a>
          <a className="btn-primary" href={href("docx")} data-testid="export-docx">Скачать Word</a>
          {isAdmin && !projectId && <a className="btn" href={href("xlsx")} data-testid="export-xlsx">Excel (все поля)</a>}
        </div>
      </div>
    </div>
  );
}
