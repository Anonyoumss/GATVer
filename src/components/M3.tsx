import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { MaterialIcon } from './common/MaterialIcon';

/**
 * Material 3 Expressive styled controls — replaces browser-native
 * <select> / <input type="date"> so every picker looks like M3 on
 * web, Linux, and the AppImage.
 */

export interface M3SelectOption {
  value: string;
  label: string;
}

export function M3Select({
  value,
  options,
  onChange,
  label,
  icon = 'expand_more',
  disabled = false,
}: {
  value: string;
  options: M3SelectOption[];
  onChange: (v: string) => void;
  label?: string;
  icon?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        className="m3-field"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        {label && <span className="m3-field-label">{label}</span>}
        <span className="m3-field-value">{current?.label ?? value}</span>
        <MaterialIcon name={open ? 'expand_less' : icon} size={18} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            className="m3-menu"
            role="listbox"
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
          >
            {options.map((o) => (
              <li key={o.value} role="option" aria-selected={o.value === value}>
                <button
                  type="button"
                  className={`m3-menu-item ${o.value === value ? 'selected' : ''}`}
                  onClick={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                >
                  <span>{o.label}</span>
                  {o.value === value && <MaterialIcon name="check" size={16} filled />}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function parseISO(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function toISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatISO(iso: string): string {
  const d = parseISO(iso);
  if (!d) return iso;
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

export function M3DateField({
  value,
  onChange,
  label = 'Date',
  min,
  max,
  disabled = false,
}: {
  value: string;
  onChange: (iso: string) => void;
  label?: string;
  min?: string;
  max?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = useMemo(() => parseISO(value), [value]);
  const [view, setView] = useState(() => {
    const d = selected ?? new Date();
    return { y: d.getFullYear(), m: d.getMonth() };
  });

  useEffect(() => {
    if (selected) setView({ y: selected.getFullYear(), m: selected.getMonth() });
  }, [selected]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);

  const cells = useMemo(() => {
    const first = new Date(view.y, view.m, 1);
    const daysInMonth = new Date(view.y, view.m + 1, 0).getDate();
    const startPad = first.getDay();
    const out: (Date | null)[] = [];
    for (let i = 0; i < startPad; i++) out.push(null);
    for (let d = 1; d <= daysInMonth; d++) out.push(new Date(view.y, view.m, d));
    return out;
  }, [view]);

  const todayISO = toISO(new Date());
  const minD = min ? parseISO(min) : null;
  const maxD = max ? parseISO(max) : null;

  const shiftMonth = (delta: number) => {
    setView((v) => {
      const d = new Date(v.y, v.m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  };

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        className="m3-field"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <span className="m3-field-label">{label}</span>
        <span className="m3-field-value">
          <MaterialIcon name="calendar_month" size={16} />
          {formatISO(value)}
        </span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="m3-cal"
            role="dialog"
            aria-label={label}
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
          >
            <div className="m3-cal-head">
              <button type="button" className="m3-cal-nav" onClick={() => shiftMonth(-1)} aria-label="Previous month">
                <MaterialIcon name="chevron_left" size={20} />
              </button>
              <strong>{MONTHS[view.m]} {view.y}</strong>
              <button type="button" className="m3-cal-nav" onClick={() => shiftMonth(1)} aria-label="Next month">
                <MaterialIcon name="chevron_right" size={20} />
              </button>
            </div>
            <div className="m3-cal-grid">
              {WEEKDAYS.map((w) => (
                <div key={w} className="m3-cal-dow">{w}</div>
              ))}
              {cells.map((d, i) => {
                if (!d) return <div key={`e${i}`} />;
                const iso = toISO(d);
                const isSel = iso === value;
                const isToday = iso === todayISO;
                const outOfRange = !!((minD && d < minD) || (maxD && d > maxD));
                return (
                  <button
                    key={iso}
                    type="button"
                    className={`m3-cal-day ${isSel ? 'selected' : ''} ${isToday && !isSel ? 'today' : ''}`}
                    disabled={outOfRange}
                    onClick={() => {
                      onChange(iso);
                      setOpen(false);
                    }}
                  >
                    {d.getDate()}
                  </button>
                );
              })}
            </div>
            <div className="m3-cal-foot">
              <button
                type="button"
                className="m3-cal-today"
                onClick={() => {
                  onChange(todayISO);
                  setOpen(false);
                }}
              >
                Today
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
