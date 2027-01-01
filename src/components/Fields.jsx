import { useState } from 'react';
import { Minus, Plus, Search, X } from 'lucide-react';

/** − / + counter. With `typed`, the number can also be typed. */
export function Stepper({ typed = false, label, value, shown = value, limits: [min, max], note, onChange }) {
  const button = 'grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-navy text-white hover:bg-navy2 disabled:opacity-30';
  return (
    <div role="group" aria-label={label} className="flex items-center justify-between gap-3 rounded-2xl bg-paper p-4">
      <div className="leading-tight">
        <div className="font-display text-lg font-bold text-navy">{label}</div>
        <div className="text-sm text-muted">{note || `${min} to ${max}`}</div>
      </div>
      <div className="flex items-center gap-2">
        <button className={button} disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Fewer: ${label}`}><Minus size={22} /></button>
        {typed
          ? <TypedNumber key={value} label={label} value={value} min={min} max={max} onChange={onChange} />
          : <output className="font-display num w-12 text-center text-3xl font-extrabold text-navy2">{shown}</output>}
        <button className={button} disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`More: ${label}`}><Plus size={22} /></button>
      </div>
    </div>
  );
}

/** Takes effect on Enter or when leaving the field, and stays within min and max. */
function TypedNumber({ label, value, min, max, onChange }) {
  const [draft, setDraft] = useState(String(value));
  const commit = () => {
    const n = draft ? Math.min(max, Math.max(min, Number(draft))) : value;
    setDraft(String(n));
    if (n !== value) onChange(n);
  };
  return (
    <input
      aria-label={label} inputMode="numeric" maxLength={3} value={draft}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(e.target.value.replace(/\D/g, ''))}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
      className="font-display num h-12 w-16 rounded-xl border-2 border-line bg-white text-center text-3xl font-extrabold text-navy2 outline-none focus:border-blue"
    />
  );
}

/** Whole number, digits only. Empty while the admin is typing. */
export function NumberField({ value, onChange, ...props }) {
  return (
    <Field
      {...props} inputMode="numeric" value={String(value)} maxLength={7}
      onChange={(text) => { const digits = text.replace(/\D/g, ''); onChange(digits && Number(digits)); }}
    />
  );
}

export function Field({ label, onChange, ...input }) {
  return (
    <label className="block text-xs font-semibold text-muted">
      {label}
      <input
        maxLength={40}
        {...input}
        onChange={(e) => onChange(e.target.value)}
        className="mt-0.5 min-h-11 w-full rounded-xl border-2 border-line bg-white px-3 text-base font-semibold text-navy2 outline-none focus:border-blue"
      />
    </label>
  );
}

export function SearchField({ label, value, onChange, onEnter, className = '' }) {
  return (
    <label className={`relative block ${className}`}>
      <span className="sr-only">{label}</span>
      <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
      <input
        type="search" value={value} placeholder={label}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && onEnter?.()}
        className="h-11 w-full rounded-xl border border-line bg-white pl-10 pr-10 text-navy2 outline-none placeholder:text-muted focus:border-blue [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button" onClick={() => onChange('')} aria-label="Clear search"
          className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-paper hover:text-navy"
        >
          <X size={18} />
        </button>
      )}
    </label>
  );
}

/** options = [[value, text], …] */
export function SelectField({ label, value, options, onChange }) {
  return (
    <select
      aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
      className="h-11 rounded-xl border border-line bg-white px-3 font-semibold text-navy outline-none focus:border-blue"
    >
      {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
    </select>
  );
}
