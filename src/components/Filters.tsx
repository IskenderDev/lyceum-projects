"use client";

import { useEffect, useId, useRef, useState } from "react";

export type Option = { id: string; name: string; hint?: string | null };

/**
 * Список вариантов одного фильтра. Длинный список получает поле поиска,
 * варианты без проектов убраны под ссылку, чтобы не шуметь.
 * testKey задаёт data-testid для e2e (opt-*, count-*); в копии для телефона его нет.
 */
export function FacetOptions({
  options, counts, selected, onToggle, testKey,
}: {
  options: Option[];
  counts: Record<string, number> | undefined;
  selected: string[];
  onToggle: (id: string) => void;
  testKey?: string;
}) {
  const [query, setQuery] = useState("");
  const [showEmpty, setShowEmpty] = useState(false);
  const needle = query.trim().toLowerCase();
  const matched = needle ? options.filter((o) => o.name.toLowerCase().includes(needle)) : options;
  const count = (id: string) => counts?.[id] ?? 0;
  const main = matched.filter((o) => count(o.id) > 0 || selected.includes(o.id));
  const empty = matched.filter((o) => !main.includes(o));
  const shown = showEmpty || needle ? [...main, ...empty] : main;
  const max = Math.max(1, ...options.map((o) => count(o.id)));

  return (
    <div>
      {options.length > 8 && (
        <div className="sticky top-0 z-10 bg-white pb-2">
        <input
          className="input h-10"
          placeholder="Найти в списке…"
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Найти в списке"
        />
        </div>
      )}
      <ul className="space-y-0.5">
        {shown.map((o) => {
          const n = count(o.id);
          const checked = selected.includes(o.id);
          return (
            <li key={o.id}>
              <label
                className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-slate-50 ${
                  checked ? "font-medium text-brand-700" : n === 0 ? "text-slate-400" : "text-slate-800"
                }`}
              >
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-brand-600"
                  checked={checked}
                  onChange={() => onToggle(o.id)}
                  data-testid={testKey ? `opt-${testKey}-${o.name}` : undefined}
                />
                <span className="min-w-0 flex-1 leading-snug">
                  {o.name}
                  {o.hint ? <span className="block text-xs font-normal text-slate-400">{o.hint}</span> : null}
                </span>
                {/* Полоска показывает, сколько проектов в варианте относительно самого крупного */}
                <span className="flex w-16 shrink-0 items-center gap-2" aria-hidden={false}>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <span className={`block h-full rounded-full ${checked ? "bg-brand-600" : "bg-brand-600/30"}`} style={{ width: `${(n / max) * 100}%` }} />
                  </span>
                  <span
                    className={`w-5 text-right tabular-nums text-xs ${checked ? "font-semibold text-brand-700" : "text-slate-500"}`}
                    data-testid={testKey ? `count-${testKey}-${o.name}` : undefined}
                  >
                    {n}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {!shown.length && <p className="px-2 py-3 text-sm text-slate-500">Ничего не нашлось.</p>}
      {!needle && empty.length > 0 && (
        <button type="button" className="mt-1 px-2 py-2 text-sm text-slate-500 underline-offset-2 hover:underline" onClick={() => setShowEmpty((x) => !x)}>
          {showEmpty ? "Скрыть варианты без проектов" : `Ещё ${empty.length} без проектов`}
        </button>
      )}
    </div>
  );
}

/**
 * Учебные годы чипами. Один клик выбирает год, клик по второму году делает период,
 * повторный клик по выбранному году снимает выбор.
 */
export function YearChips({
  years, counts, yfrom, yto, onChange, withTestIds,
}: {
  years: { id: string; label: string; startYear: number }[];
  counts: Record<string, number> | undefined;
  yfrom?: number;
  yto?: number;
  onChange: (yfrom?: number, yto?: number) => void;
  withTestIds?: boolean;
}) {
  const sorted = [...years].sort((a, b) => a.startYear - b.startYear);
  const inRange = (y: number) => (yfrom || yto ? (!yfrom || y >= yfrom) && (!yto || y <= yto) : false);
  const click = (y: number) => {
    if (yfrom === y && yto === y) return onChange(undefined, undefined);
    if (yfrom && yfrom === yto) return onChange(Math.min(yfrom, y), Math.max(yfrom, y));
    onChange(y, y);
  };
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {sorted.map((y) => {
          const on = inRange(y.startYear);
          const n = counts?.[y.startYear] ?? 0;
          return (
            <button
              key={y.id}
              type="button"
              aria-pressed={on}
              onClick={() => click(y.startYear)}
              className={`min-h-11 touch-manipulation rounded-full border px-3.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${
                on ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 bg-white text-slate-800 hover:border-slate-400"
              }`}
              data-testid={withTestIds ? `year-${y.startYear}` : undefined}
            >
              {y.label} <span className={`tabular-nums text-xs ${on ? "text-white/80" : "text-slate-400"}`}>{n}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-slate-500">Нажмите второй год, чтобы выбрать период.</p>
    </div>
  );
}

/**
 * Кнопка фильтра с выпадающим окном. Окно всегда в разметке (скрыто атрибутом hidden),
 * чтобы счётчики были доступны и не пересчитывались при открытии.
 */
export function FilterPopover({
  label, value, active, open, onOpenChange, title, hint, testKey, onClear, children,
}: {
  onClear?: () => void;
  label: string;
  value?: string;
  active: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  hint?: string;
  testKey: string;
  children: React.ReactNode;
}) {
  const id = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const [alignRight, setAlignRight] = useState(false);

  useEffect(() => {
    if (!open) return;
    const r = btn.current?.getBoundingClientRect();
    setAlignRight(!!r && r.left + 352 > window.innerWidth - 16);
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) onOpenChange(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onOpenChange(false);
        btn.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onOpenChange]);

  return (
    <div ref={wrap} className="relative">
      <button
        ref={btn}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => onOpenChange(!open)}
        className={`filter-btn max-w-80 ${active ? "filter-btn-on" : ""} ${open && !active ? "border-slate-400" : ""}`}
        data-testid={`facet-btn-${testKey}`}
      >
        <span className="truncate">{value ?? label}</span>
        <svg aria-hidden viewBox="0 0 12 12" className={`size-3 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}>
          <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div
        id={id}
        role="dialog"
        aria-label={title}
        hidden={!open}
        className={`pop-in absolute top-full z-30 mt-2 w-[22rem] rounded-xl border border-slate-200 bg-white p-2 shadow-[0_12px_32px_-8px_rgb(15_23_42/0.18),0_2px_6px_rgb(15_23_42/0.06)] ${alignRight ? "right-0" : "left-0"}`}
        data-testid={`facet-${testKey}`}
      >
        <div className="mb-1 flex items-start gap-2 px-2 pt-1">
          <div className="flex-1">
            <p className="text-sm font-semibold text-slate-900">{title}</p>
            {hint && <p className="text-xs text-slate-500">{hint}</p>}
          </div>
          {active && onClear && (
            <button type="button" className="rounded-md px-1.5 py-0.5 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-900" onClick={onClear}>
              Очистить
            </button>
          )}
        </div>
        <div className="max-h-[min(26rem,60vh)] overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>
  );
}

/** Шторка: на телефоне выезжает снизу на весь экран, на компьютере справа. */
export function Sheet({
  open, onClose, title, children, footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={title}>
      <div className="fade-in absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div
        ref={panel}
        tabIndex={-1}
        className="sheet-in absolute inset-x-0 bottom-0 flex max-h-[92dvh] flex-col rounded-t-2xl bg-white shadow-2xl outline-none lg:inset-y-0 lg:left-auto lg:right-0 lg:max-h-none lg:w-[26rem] lg:rounded-none lg:rounded-l-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="text-base">{title}</h2>
          <button type="button" className="grid size-11 place-items-center rounded-full text-xl text-slate-500 hover:bg-slate-100" onClick={onClose} aria-label="Закрыть">
            ×
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-2">{children}</div>
        <div className="flex items-center gap-2 border-t border-slate-100 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>
      </div>
    </div>
  );
}

/** Сворачиваемая группа внутри шторки. */
export function Section({ title, hint, count, defaultOpen, children }: { title: string; hint?: string; count: number; defaultOpen?: boolean; children: React.ReactNode }) {
  return (
    <details className="group border-b border-slate-100 py-1 last:border-0" open={defaultOpen || count > 0}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
        <span className="flex-1 py-1">
          <span className="block text-sm font-semibold text-slate-900">{title}</span>
          {hint && <span className="block text-xs text-slate-500">{hint}</span>}
        </span>
        {count > 0 && <span className="rounded-full bg-brand-600 px-2 py-0.5 text-xs font-medium text-white">{count}</span>}
        <svg aria-hidden viewBox="0 0 12 12" className="size-3 text-slate-400 transition-transform group-open:rotate-180">
          <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <div className="pb-3">{children}</div>
    </details>
  );
}
