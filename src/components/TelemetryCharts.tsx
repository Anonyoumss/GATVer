import type { QuizAttempt } from '../types/gat';

interface TelemetryChartsProps {
  attempts: QuizAttempt[];
}

export function TelemetryCharts({ attempts }: TelemetryChartsProps) {
  const recent = attempts.slice(0, 10).reverse();

  if (recent.length === 0) {
    return (
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Score Telemetry</h3>
        <p style={{ color: 'var(--md-sys-color-on-surface-variant)', margin: 0 }}>
          Complete your first quiz to see accuracy trends here.
        </p>
      </div>
    );
  }

  return (
    <div className="card">
      <h3 style={{ marginTop: 0, marginBottom: 14 }}>Recent Accuracy Telemetry</h3>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 140, paddingTop: 10 }}>
        {recent.map((att, idx) => (
          <div
            key={att.id}
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 6,
              height: '100%',
              justifyContent: 'flex-end',
            }}
            title={`${att.title}: ${att.accuracy}%`}
          >
            <span style={{ fontSize: '0.75rem', fontWeight: 600 }}>{att.accuracy}%</span>
            <div
              style={{
                width: '100%',
                maxWidth: 36,
                height: `${Math.max(8, att.accuracy)}%`,
                backgroundColor: 'var(--md-sys-color-primary)',
                borderRadius: '6px 6px 2px 2px',
              }}
            />
            <span style={{ fontSize: '0.72rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
              #{idx + 1}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
