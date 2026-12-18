import { motion } from 'motion/react';
import type { ReactNode } from 'react';

const PALETTE = [
  'var(--md-sys-color-primary)',
  '#7c9cf5',
  '#d9930d',
  '#e0655f',
  '#48b884',
  '#b57edc',
  '#4ea8de',
];

function ChartCard({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div>
        <h3 style={{ margin: 0 }}>{title}</h3>
        {subtitle && (
          <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
            {subtitle}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}

export interface BarDatum {
  label: string;
  value: number; // 0-100 for accuracy bars, or raw count for count bars
  hint?: string;
  color?: string;
}

/** Animated vertical bar chart (accuracy % or counts). */
export function BarChart({ data, max = 100, unit = '%' }: { data: BarDatum[]; max?: number; unit?: string }) {
  if (data.length === 0) {
    return <p style={{ color: 'var(--md-sys-color-on-surface-variant)', margin: 0 }}>No data yet.</p>;
  }
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 160, paddingTop: 8 }}>
      {data.map((d, i) => {
        const pct = Math.min(100, Math.max(2, (d.value / max) * 100));
        const color = d.color ?? (d.value >= 85 ? 'var(--md-sys-color-success)' : d.value >= 70 ? 'var(--md-sys-color-primary)' : d.value >= 40 ? '#d9930d' : 'var(--md-sys-color-error)');
        return (
          <div
            key={d.label + i}
            title={d.hint ?? `${d.label}: ${d.value}${unit}`}
            style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, height: '100%', justifyContent: 'flex-end', minWidth: 0 }}
          >
            <span style={{ fontSize: '0.72rem', fontWeight: 700 }}>{d.value}{unit === '%' ? '%' : ''}</span>
            <motion.div
              initial={{ height: 0 }}
              animate={{ height: `${pct}%` }}
              transition={{ duration: 0.6, delay: i * 0.04, ease: 'easeOut' }}
              style={{ width: '100%', maxWidth: 34, backgroundColor: color, borderRadius: '6px 6px 2px 2px' }}
            />
            <span style={{ fontSize: '0.68rem', color: 'var(--md-sys-color-on-surface-variant)', textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>
              {d.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export interface HBarDatum {
  label: string;
  value: number;
  color?: string;
}

/** Animated horizontal bars — good for "questions done per topic". */
export function HBars({ data, color = 'var(--md-sys-color-primary)' }: { data: HBarDatum[]; color?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  if (data.length === 0) {
    return <p style={{ color: 'var(--md-sys-color-on-surface-variant)', margin: 0 }}>No data yet.</p>;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {data.map((d, i) => (
        <div key={d.label + i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ width: 110, flexShrink: 0, fontSize: '0.78rem', color: 'var(--md-sys-color-on-surface-variant)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={d.label}>
            {d.label}
          </span>
          <div style={{ flex: 1, height: 16, borderRadius: 6, backgroundColor: 'var(--md-sys-color-surface)', overflow: 'hidden' }}>
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${(d.value / max) * 100}%` }}
              transition={{ duration: 0.55, delay: i * 0.05, ease: 'easeOut' }}
              style={{ height: '100%', borderRadius: 6, backgroundColor: d.color ?? color }}
            />
          </div>
          <span style={{ width: 34, textAlign: 'right', fontSize: '0.78rem', fontWeight: 700 }}>{d.value}</span>
        </div>
      ))}
    </div>
  );
}

export interface DonutDatum {
  label: string;
  value: number;
  color?: string;
}

/** Animated donut/pie chart with legend. */
export function DonutChart({ data, size = 180 }: { data: DonutDatum[]; size?: number }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (total === 0) {
    return <p style={{ color: 'var(--md-sys-color-on-surface-variant)', margin: 0 }}>No data yet.</p>;
  }
  const r = 62;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
      <svg width={size} height={size} viewBox="0 0 160 160" style={{ transform: 'rotate(-90deg)', flexShrink: 0 }}>
        <circle cx="80" cy="80" r={r} fill="none" stroke="var(--md-sys-color-surface)" strokeWidth="20" />
        {data.map((d, i) => {
          const frac = d.value / total;
          const dash = frac * c;
          const el = (
            <motion.circle
              key={d.label + i}
              cx="80" cy="80" r={r} fill="none"
              stroke={d.color ?? PALETTE[i % PALETTE.length]}
              strokeWidth="20"
              strokeDasharray={`${dash} ${c - dash}`}
              initial={{ strokeDashoffset: c }}
              animate={{ strokeDashoffset: -offset }}
              transition={{ duration: 0.7, delay: i * 0.12, ease: 'easeOut' }}
            />
          );
          offset += dash;
          return el;
        })}
        <text
          x="80" y="80" textAnchor="middle" dominantBaseline="central"
          fill="var(--md-sys-color-on-surface)" fontSize="22" fontWeight="800"
          style={{ transform: 'rotate(90deg)', transformOrigin: '80px 80px' }}
        >
          {total}
        </text>
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 140 }}>
        {data.map((d, i) => (
          <div key={d.label + i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem' }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: d.color ?? PALETTE[i % PALETTE.length], flexShrink: 0 }} />
            <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>{d.label}</span>
            <strong style={{ marginLeft: 'auto' }}>{d.value}</strong>
            <span style={{ color: 'var(--md-sys-color-on-surface-variant)', width: 38, textAlign: 'right' }}>
              {Math.round((d.value / total) * 100)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Animated accuracy trend line across attempts. */
export function TrendChart({ data }: { data: { label: string; accuracy: number }[] }) {
  if (data.length < 2) {
    return <p style={{ color: 'var(--md-sys-color-on-surface-variant)', margin: 0 }}>Complete at least 2 sessions to see a trend.</p>;
  }
  const w = 560;
  const h = 140;
  const pad = 24;
  const stepX = (w - pad * 2) / (data.length - 1);
  const pts = data.map((d, i) => ({
    x: pad + i * stepX,
    y: h - pad - (d.accuracy / 100) * (h - pad * 2),
    ...d,
  }));
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
  const area = `${line} L${pts[pts.length - 1].x},${h - pad} L${pts[0].x},${h - pad} Z`;

  return (
    <div style={{ width: '100%' }}>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        style={{ display: 'block', width: '100%', height: 'auto' }}
      >
        {[25, 50, 75, 100].map((g) => (
          <g key={g}>
            <line x1={pad} x2={w - pad} y1={h - pad - (g / 100) * (h - pad * 2)} y2={h - pad - (g / 100) * (h - pad * 2)} stroke="var(--md-sys-color-outline)" strokeDasharray="3 4" />
            <text x={4} y={h - pad - (g / 100) * (h - pad * 2) + 4} fontSize="9" fill="var(--md-sys-color-on-surface-variant)">{g}%</text>
          </g>
        ))}
        <motion.path
          d={area}
          fill="var(--md-sys-color-primary-container)"
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.5 }}
          transition={{ duration: 0.8, delay: 0.4 }}
        />
        <motion.path
          d={line}
          fill="none"
          stroke="var(--md-sys-color-primary)"
          strokeWidth="2.5"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1, ease: 'easeInOut' }}
        />
        {pts.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="4" fill={p.accuracy >= 85 ? 'var(--md-sys-color-success)' : p.accuracy >= 70 ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-error)'} stroke="var(--md-sys-color-surface-card)" strokeWidth="2" />
            <title>{`${p.label}: ${p.accuracy}%`}</title>
          </g>
        ))}
      </svg>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--md-sys-color-on-surface-variant)', padding: '0 8px' }}>
        <span>{data[0].label}</span>
        <span>{data[data.length - 1].label}</span>
      </div>
    </div>
  );
}
