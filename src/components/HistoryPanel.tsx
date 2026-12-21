import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { MistakeRecord, QuizAttempt } from '../types/gat';
import { questionsById, TYPE_LABELS } from '../utils/quizGenerator';
import { MaterialIcon } from './common/MaterialIcon';

interface HistoryPanelProps {
  attempts: QuizAttempt[];
  mistakes: Record<string, MistakeRecord>;
  onRetake: (attempt: QuizAttempt) => void;
}

type KindFilter = 'all' | QuizAttempt['kind'];

const KIND_LABELS: Record<QuizAttempt['kind'], string> = {
  module: 'Module',
  module_type: 'Module (by type)',
  part24: '24-Q Section',
  mock48: 'Mock Test',
  mistakes: 'Mistake Review',
  review: 'Test Night Review',
};

export function HistoryPanel({ attempts, mistakes, onRetake }: HistoryPanelProps) {
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(
    () => attempts.filter((a) => kindFilter === 'all' || a.kind === kindFilter),
    [attempts, kindFilter]
  );

  const stats = useMemo(() => {
    const totalQ = filtered.reduce((s, a) => s + a.totalQuestions, 0);
    const totalC = filtered.reduce((s, a) => s + a.correctCount, 0);
    return {
      count: filtered.length,
      avg: totalQ > 0 ? Math.round((totalC / totalQ) * 100) : 0,
      best: filtered.length ? Math.max(...filtered.map((a) => a.accuracy)) : 0,
    };
  }, [filtered]);

  const formatDuration = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m ${s}s`;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0 }}>Previous Tests</h2>
          <p style={{ margin: '4px 0 0', color: 'var(--md-sys-color-on-surface-variant)' }}>
            Every completed session is stored locally (and synced to PocketBase when configured). Expand any test to review answers, or retake it.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as KindFilter)}
            style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--md-sys-color-outline)', background: 'var(--md-sys-color-background)', color: 'var(--md-sys-color-on-surface)' }}
          >
            <option value="all">All Types</option>
            <option value="module">Modules</option>
            <option value="module_type">Module by Type</option>
            <option value="part24">24-Q Sections</option>
            <option value="mock48">Mock Tests</option>
            <option value="mistakes">Mistake Reviews</option>
          </select>
          <span className="chip">{stats.count} tests</span>
          <span className="chip">Avg {stats.avg}%</span>
          <span className="chip">Best {stats.best}%</span>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <p style={{ margin: 0, color: 'var(--md-sys-color-on-surface-variant)' }}>
            No completed tests match this filter yet.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filtered.map((att) => {
            const expanded = expandedId === att.id;
            const reviewItems = Object.entries(att.answers ?? {})
              .map(([qid, chosen]) => ({ q: questionsById[qid], chosen }))
              .filter((x) => x.q);
            return (
              <div key={att.id} className="card" style={{ padding: 14 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div>
                    <strong>{att.title}</strong>
                    <div style={{ fontSize: '0.8rem', color: 'var(--md-sys-color-on-surface-variant)', marginTop: 2 }}>
                      {KIND_LABELS[att.kind]} · {new Date(att.completedAt).toLocaleString()} · {formatDuration(att.durationSeconds)}
                      {att.timed ? ' · Timed' : ' · Untimed'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="chip">
                      <MaterialIcon name="task_alt" size={13} /> {att.correctCount}/{att.totalQuestions} ({att.accuracy}%)
                    </span>
                    <button className="btn" onClick={() => setExpandedId(expanded ? null : att.id)}>
                      {expanded ? 'Hide Review' : 'Review'}
                    </button>
                    <button
                      className="btn btn-primary"
                      onClick={() => onRetake(att)}
                    >
                      <MaterialIcon name="play_arrow" size={13} filled /> Retake
                    </button>
                  </div>
                </div>

                <AnimatePresence>
                  {expanded && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      style={{ overflow: 'hidden' }}
                    >
                      <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {reviewItems.length === 0 && (
                          <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                            No per-question answer data stored for this session.
                          </p>
                        )}
                        {reviewItems.slice(0, 60).map(({ q, chosen }) => {
                          const ok = chosen === q.correctLabel;
                          const m = mistakes[q.id];
                          return (
                            <div
                              key={q.id}
                              style={{
                                padding: '8px 10px',
                                borderRadius: 8,
                                border: '1px solid var(--md-sys-color-outline)',
                                backgroundColor: ok
                                  ? 'var(--md-sys-color-success-container)'
                                  : 'var(--md-sys-color-error-container)',
                                fontSize: '0.84rem',
                              }}
                            >
                              <span className="chip" style={{ marginRight: 6 }}>{TYPE_LABELS[q.type]}</span>
                              <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
                                You: <strong>{chosen ?? '—'}</strong> · Correct: <strong>{q.correctLabel}</strong>
                                {m && m.missCount > 1 && <span className="chip chip-danger" style={{ marginLeft: 6 }}>Missed {m.missCount}x total</span>}
                              </span>
                            </div>
                          );
                        })}
                        {reviewItems.length > 60 && (
                          <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                            Showing first 60 of {reviewItems.length} answered questions.
                          </p>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
