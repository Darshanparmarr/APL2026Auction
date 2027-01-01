import { Minus, Plus } from 'lucide-react';

export function Stepper({ label, value, shown = value, limits: [min, max], note, onChange }) {
  const button = 'grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-navy text-white hover:bg-navy2 disabled:opacity-30';
  return (
    <div role="group" aria-label={label} className="flex items-center justify-between gap-3 rounded-2xl bg-paper p-4">
      <div className="leading-tight">
        <div className="font-display text-lg font-bold text-navy">{label}</div>
        <div className="text-sm text-muted">{note || `${min} to ${max}`}</div>
      </div>
      <div className="flex items-center gap-2">
        <button className={button} disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Fewer: ${label}`}><Minus size={22} /></button>
        <output className="font-display num w-12 text-center text-3xl font-extrabold text-navy2">{shown}</output>
        <button className={button} disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`More: ${label}`}><Plus size={22} /></button>
      </div>
    </div>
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
