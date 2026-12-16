import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import type { QuizAttempt, QuizSession } from '../types/gat';
import { TYPE_LABELS } from '../utils/quizGenerator';
import { ProgressRing } from './ProgressRing';

interface QuizRunnerProps {
  session: QuizSession;
  onFinish: (attempt: QuizAttempt) => void;
  onExit: () => void;
}

export function QuizRunner({ session, onFinish, onExit }: QuizRunnerProps) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [submittedAttempt, setSubmittedAttempt] = useState<QuizAttempt | null>(null);

  const totalSeconds = session.timed
    ? session.questions.length * session.secondsPerQuestion
    : 0;

  useEffect(() => {
    if (submittedAttempt) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        if (session.timed && next >= totalSeconds) {
          window.clearInterval(timer);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [session.timed, totalSeconds, submittedAttempt]);

  useEffect(() => {
    if (session.timed && !submittedAttempt && elapsedSeconds >= totalSeconds && totalSeconds > 0) {
      handleSubmit();
    }
  }, [elapsedSeconds, session.timed, totalSeconds, submittedAttempt]);

  const currentQ = session.questions[currentIdx];
  const passage = currentQ?.passageId ? session.passagesById[currentQ.passageId] : null;

  const answeredCount = useMemo(
    () => Object.keys(answers).length,
    [answers]
  );

  function handleSelect(label: string) {
    if (submittedAttempt || !currentQ) return;
    setAnswers((prev) => ({ ...prev, [currentQ.id]: label }));
  }

  function handleSubmit() {
    let correct = 0;
    for (const q of session.questions) {
      if (answers[q.id] === q.correctLabel) {
        correct++;
      }
    }
    const accuracy =
      session.questions.length > 0
        ? Math.round((correct / session.questions.length) * 100)
        : 0;

    const attempt: QuizAttempt = {
      id: `att-${Date.now()}`,
      sessionId: session.id,
      title: session.title,
      kind: session.kind,
      moduleId: session.moduleId,
      typeFilter: session.typeFilter,
      partIndex: session.partIndex,
      mockIndex: session.mockIndex,
      timed: session.timed,
      startedAt: new Date(Date.now() - elapsedSeconds * 1000).toISOString(),
      completedAt: new Date().toISOString(),
      durationSeconds: elapsedSeconds,
      totalQuestions: session.questions.length,
      correctCount: correct,
      accuracy,
      answers,
    };

    setSubmittedAttempt(attempt);
    onFinish(attempt);
  }

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (submittedAttempt) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        style={{ display: 'flex', flexDirection: 'column', gap: 20 }}
      >
        <div className="card" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 20 }}>
          <div>
            <span className="chip">Session Complete</span>
            <h2 style={{ margin: '8px 0 4px' }}>{session.title}</h2>
            <p style={{ margin: 0, color: 'var(--md-sys-color-on-surface-variant)' }}>
              Score: {submittedAttempt.correctCount} / {submittedAttempt.totalQuestions} · Time: {formatTime(submittedAttempt.durationSeconds)}
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <ProgressRing percent={submittedAttempt.accuracy} />
            <button className="btn btn-primary" onClick={onExit}>
              Back to Dashboard
            </button>
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Question Review</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {session.questions.map((q, idx) => {
              const userAns = submittedAttempt.answers[q.id];
              const isCorrect = userAns === q.correctLabel;
              return (
                <div
                  key={q.id}
                  style={{
                    padding: 14,
                    borderRadius: 10,
                    border: '1px solid var(--md-sys-color-outline)',
                    backgroundColor: isCorrect
                      ? 'var(--md-sys-color-success-container)'
                      : 'var(--md-sys-color-error-container)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                    <strong>
                      Q{idx + 1} · {TYPE_LABELS[q.type]}
                    </strong>
                    <span className="chip">
                      Module {q.moduleNumber}: {q.moduleTitle}
                    </span>
                  </div>
                  <div
                    className="q-prompt"
                    style={{ marginBottom: 8 }}
                    dangerouslySetInnerHTML={{ __html: q.promptHtml || q.promptText }}
                  />
                  <div style={{ fontSize: '0.9rem' }}>
                    Your answer: <strong>{userAns ?? 'Unanswered'}</strong> · Correct answer:{' '}
                    <strong>{q.correctLabel}</strong>
                    {q.answerSource === 'inferred_fallback' && (
                      <span style={{ marginLeft: 8, opacity: 0.75 }}>(Auto-verified key)</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </motion.div>
    );
  }

  if (!currentQ) {
    return (
      <div className="card">
        <p>No questions available for this selection.</p>
        <button className="btn" onClick={onExit}>Back</button>
      </div>
    );
  }

  const remainingSeconds = Math.max(0, totalSeconds - elapsedSeconds);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
    >
      <div className="card" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{session.title}</h2>
          <span style={{ fontSize: '0.85rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
            Question {currentIdx + 1} of {session.questions.length} · Answered {answeredCount}/{session.questions.length}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="chip">
            {session.timed ? `Time Left: ${formatTime(remainingSeconds)}` : `Elapsed: ${formatTime(elapsedSeconds)}`}
          </span>
          <button className="btn" onClick={onExit}>Exit</button>
          <button className="btn btn-primary" onClick={handleSubmit}>Submit Quiz</button>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: passage ? 'repeat(auto-fit, minmax(320px, 1fr))' : '1fr',
          gap: 16,
          alignItems: 'start',
        }}
      >
        {passage && (
          <div className="card" style={{ maxHeight: '65vh', overflowY: 'auto' }}>
            <span className="chip" style={{ marginBottom: 8 }}>Reading Passage</span>
            <h3 style={{ marginTop: 4 }}>{passage.title}</h3>
            <div
              className="passage-body"
              style={{ fontSize: '0.96rem', lineHeight: 1.65 }}
              dangerouslySetInnerHTML={{ __html: passage.bodyHtml }}
            />
          </div>
        )}

        <div className="card">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <span className="chip">{TYPE_LABELS[currentQ.type]}</span>
              <span className="chip">Module {currentQ.moduleNumber}: {currentQ.moduleTitle}</span>
            </div>
            <button
              className="btn"
              onClick={() =>
                setFlagged((prev) => ({ ...prev, [currentQ.id]: !prev[currentQ.id] }))
              }
            >
              {flagged[currentQ.id] ? 'Flagged' : 'Flag Question'}
            </button>
          </div>

          <div
            className="q-prompt"
            style={{ fontSize: '1.08rem', fontWeight: 500, marginBottom: 16 }}
            dangerouslySetInnerHTML={{ __html: currentQ.promptHtml || currentQ.promptText }}
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {currentQ.choices.map((ch) => {
              const selected = answers[currentQ.id] === ch.label;
              return (
                <button
                  key={ch.label}
                  onClick={() => handleSelect(ch.label)}
                  style={{
                    textAlign: 'left',
                    padding: '12px 14px',
                    borderRadius: 10,
                    border: selected
                      ? '2px solid var(--md-sys-color-primary)'
                      : '1px solid var(--md-sys-color-outline)',
                    backgroundColor: selected
                      ? 'var(--md-sys-color-primary-container)'
                      : 'var(--md-sys-color-surface-card)',
                    color: 'var(--md-sys-color-on-surface)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    fontSize: '0.96rem',
                  }}
                >
                  <span
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 8,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 700,
                      backgroundColor: selected
                        ? 'var(--md-sys-color-primary)'
                        : 'var(--md-sys-color-surface)',
                      color: selected
                        ? 'var(--md-sys-color-on-primary)'
                        : 'var(--md-sys-color-on-surface)',
                    }}
                  >
                    {ch.label}
                  </span>
                  <span>{ch.text}</span>
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 20 }}>
            <button
              className="btn"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            >
              Previous
            </button>
            <button
              className="btn btn-primary"
              disabled={currentIdx === session.questions.length - 1}
              onClick={() =>
                setCurrentIdx((i) => Math.min(session.questions.length - 1, i + 1))
              }
            >
              Next
            </button>
          </div>
        </div>
      </div>

      <div className="card">
        <div style={{ fontSize: '0.85rem', fontWeight: 600, marginBottom: 10 }}>
          Question Navigator
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {session.questions.map((q, idx) => {
            const isCurrent = idx === currentIdx;
            const isAnswered = Boolean(answers[q.id]);
            const isFlagged = Boolean(flagged[q.id]);
            return (
              <button
                key={q.id}
                onClick={() => setCurrentIdx(idx)}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  border: isCurrent
                    ? '2px solid var(--md-sys-color-primary)'
                    : '1px solid var(--md-sys-color-outline)',
                  backgroundColor: isFlagged
                    ? '#e9dfbe'
                    : isAnswered
                    ? 'var(--md-sys-color-primary-container)'
                    : 'var(--md-sys-color-surface-card)',
                  fontWeight: 600,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                }}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      </div>
    </motion.div>
  );
}
