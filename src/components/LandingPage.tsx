import { motion } from 'motion/react';
import { gatBank, allQuestions, TYPE_LABELS } from '../utils/quizGenerator';
import type { QuizAttempt, UserProfile } from '../types/gat';
import { PlayIcon, BookIcon, TargetIcon, LayersIcon, ChartIcon, FlameIcon } from './Icons';

interface LandingPageProps {
  attempts: QuizAttempt[];
  mistakesCount: number;
  profile: UserProfile | null;
  onStart: () => void;
  onGoStats: () => void;
}

export function LandingPage({ attempts, mistakesCount, profile, onStart, onGoStats }: LandingPageProps) {
  const totalQuestions = allQuestions.length;
  const sampleQ = allQuestions[Math.floor(allQuestions.length / 3)];
  const answered = attempts.reduce((s, a) => s + a.totalQuestions, 0);
  const correct = attempts.reduce((s, a) => s + a.correctCount, 0);
  const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : null;

  const stats = [
    { icon: <BookIcon size={18} />, value: '14', label: 'Modules' },
    { icon: <TargetIcon size={18} />, value: String(totalQuestions), label: 'Questions' },
    { icon: <LayersIcon size={18} />, value: '17', label: 'Mock Tests' },
    { icon: <ChartIcon size={18} />, value: '14', label: 'ETEC Sections' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Hero */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="card hero-gradient"
        style={{ padding: '36px 28px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 24 }}
      >
        <div style={{ maxWidth: 520 }}>
          <span className="chip chip-primary">GAT Verbal · ETEC Format</span>
          <h1 className="stat-hero" style={{ margin: '14px 0 10px' }}>
            Master the GAT,<br />one question at a time.
          </h1>
          <p style={{ margin: '0 0 20px', color: 'var(--md-sys-color-on-surface-variant)', fontSize: '1.02rem' }}>
            {totalQuestions} exam-style verbal questions across {gatBank.modules.length} modules,
            official 24-question sections, full 48-question mocks, an AI tutor, and a
            statistics engine that shows exactly where you're weak.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" onClick={onStart} data-tip="Jump into your modules">
              <PlayIcon /> Start Practicing
            </button>
            <button className="btn" onClick={onGoStats} data-tip="See your progress dashboard">
              <ChartIcon /> My Statistics
            </button>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {stats.map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.15 + i * 0.07, type: 'spring', stiffness: 260, damping: 18 }}
              className="card"
              style={{ minWidth: 110, textAlign: 'center', padding: '16px 14px' }}
            >
              <div style={{ color: 'var(--md-sys-color-primary)', display: 'flex', justifyContent: 'center' }}>{s.icon}</div>
              <div className="stat-hero" style={{ fontSize: '1.7rem' }}>{s.value}</div>
              <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--md-sys-color-on-surface-variant)' }}>{s.label}</div>
            </motion.div>
          ))}
        </div>
      </motion.div>

      {/* Personal snapshot */}
      <div className="grid-3">
        <motion.div
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
          className="card"
          style={{ display: 'flex', alignItems: 'center', gap: 14 }}
        >
          <div style={{ width: 46, height: 46, borderRadius: '50%', backgroundColor: 'var(--md-sys-color-tertiary-container)', color: 'var(--md-sys-color-on-tertiary-container)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <FlameIcon size={22} />
          </div>
          <div>
            <div className="stat-hero" style={{ fontSize: '1.5rem' }}>{profile?.streakDays ?? 0}d</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--md-sys-color-on-surface-variant)' }}>Day streak — keep it burning</div>
          </div>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.16 }}
          className="card"
        >
          <div className="stat-hero" style={{ fontSize: '1.5rem' }}>{answered.toLocaleString()}</div>
          <div style={{ fontSize: '0.8rem', color: 'var(--md-sys-color-on-surface-variant)' }}>Questions answered{accuracy !== null ? ` · ${accuracy}% accuracy` : ''}</div>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }}
          className="card"
        >
          <div className="stat-hero" style={{ fontSize: '1.5rem' }}>{attempts.length}</div>
          <div style={{ fontSize: '0.8rem', color: 'var(--md-sys-color-on-surface-variant)' }}>Tests completed · {mistakesCount} mistakes logged</div>
        </motion.div>
      </div>

      {/* Sample question */}
      {sampleQ && (
        <motion.div
          initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.28 }}
          className="card"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0 }}>Try a real question</h3>
            <div style={{ display: 'flex', gap: 6 }}>
              <span className="chip">{TYPE_LABELS[sampleQ.type]}</span>
              <span className="chip">Module {sampleQ.moduleNumber}</span>
            </div>
          </div>
          <div className="q-prompt" style={{ marginBottom: 12 }} dangerouslySetInnerHTML={{ __html: sampleQ.promptHtml || sampleQ.promptText }} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8 }}>
            {sampleQ.choices.map((c) => (
              <div key={c.label} className="card" style={{ padding: '10px 12px', fontSize: '0.88rem', backgroundColor: 'var(--md-sys-color-surface)' }}>
                <strong style={{ marginRight: 6 }}>{c.label})</strong>{c.text}
              </div>
            ))}
          </div>
          <p style={{ margin: '12px 0 0', fontSize: '0.82rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
            Answer: <strong>{sampleQ.correctLabel}</strong> — start a module quiz to practice questions like this with timing, flags, and AI hints.
          </p>
        </motion.div>
      )}
    </div>
  );
}
