import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type {
  MistakeRecord,
  QuestionType,
  QuizAttempt,
  QuizSession,
  StudyPlan,
  UserProfile,
} from './types/gat';
import {
  buildMistakeQuiz,
  buildMock48,
  buildModuleQuiz,
  buildPart24,
  gatBank,
  questionsById,
  TYPE_LABELS,
} from './utils/quizGenerator';
import {
  exportAllData,
  importAllData,
  loadAttempts,
  loadMistakes,
  loadPlan,
  loadProfile,
  saveAttempts,
  saveMistakes,
  savePlan,
  saveProfile,
  type ExportBundle,
} from './utils/storage';
import { autoCheckPlanTasks, generateStudyPlan } from './utils/studyPlan';
import { QuizRunner } from './components/QuizRunner';
import { TelemetryCharts } from './components/TelemetryCharts';
import { ProgressRing } from './components/ProgressRing';

type TabId = 'modules' | 'parts' | 'mocks' | 'mistakes' | 'plan';

export function App() {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [tab, setTab] = useState<TabId>('modules');
  const [timedMode, setTimedMode] = useState(true);
  const [activeSession, setActiveSession] = useState<QuizSession | null>(null);

  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [mistakes, setMistakes] = useState<Record<string, MistakeRecord>>({});
  const [plan, setPlan] = useState<StudyPlan | null>(null);

  const [examDateInput, setExamDateInput] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });
  const [dailyHoursInput, setDailyHoursInput] = useState(2);
  const [legalModal, setLegalModal] = useState<'tos' | 'privacy' | null>(null);

  useEffect(() => {
    setProfile(loadProfile());
    setAttempts(loadAttempts());
    setMistakes(loadMistakes());
    setPlan(loadPlan());
    const t = window.setTimeout(() => setLoading(false), 220);
    return () => window.clearTimeout(t);
  }, []);

  function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    const next: UserProfile = {
      name: trimmed,
      createdAt: new Date().toISOString(),
      streakDays: 0,
      lastActiveDate: null,
    };
    saveProfile(next);
    setProfile(next);
  }

  function handleQuizFinish(attempt: QuizAttempt) {
    const nextAttempts = [attempt, ...attempts];
    setAttempts(nextAttempts);
    saveAttempts(nextAttempts);

    // Log mistakes
    const nextMistakes = { ...mistakes };
    const sessionQuestions = activeSession?.questions ?? [];
    for (const q of sessionQuestions) {
      const chosen = attempt.answers[q.id];
      if (chosen !== q.correctLabel) {
        const prev = nextMistakes[q.id];
        nextMistakes[q.id] = {
          questionId: q.id,
          missCount: (prev?.missCount ?? 0) + 1,
          lastMissedAt: attempt.completedAt,
          lastSelectedLabel: chosen ?? 'Unanswered',
        };
      }
    }
    setMistakes(nextMistakes);
    saveMistakes(nextMistakes);

    // Update streak
    if (profile) {
      const todayISO = new Date().toISOString().slice(0, 10);
      let streak = profile.streakDays;
      if (profile.lastActiveDate !== todayISO) {
        streak += 1;
      }
      const nextProf: UserProfile = {
        ...profile,
        streakDays: streak,
        lastActiveDate: todayISO,
      };
      setProfile(nextProf);
      saveProfile(nextProf);
    }

    // Auto-check study plan
    const nextPlan = autoCheckPlanTasks(plan, attempt);
    if (nextPlan) {
      setPlan(nextPlan);
      savePlan(nextPlan);
    }
  }

  function handleExportJson() {
    const bundle = exportAllData();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scholargat-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImportJson(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const bundle = JSON.parse(String(reader.result)) as ExportBundle;
        importAllData(bundle);
        setProfile(loadProfile());
        setAttempts(loadAttempts());
        setMistakes(loadMistakes());
        setPlan(loadPlan());
      } catch {
        alert('Invalid backup JSON file.');
      }
    };
    reader.readAsText(file);
  }

  const mistakeList = useMemo(
    () =>
      Object.values(mistakes).sort((a, b) => b.missCount - a.missCount),
    [mistakes]
  );

  const repeatMistakes = useMemo(
    () => mistakeList.filter((m) => m.missCount >= 2),
    [mistakeList]
  );

  const moduleCompletionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const att of attempts) {
      if (att.kind === 'module' && att.moduleId) {
        counts[att.moduleId] = (counts[att.moduleId] ?? 0) + 1;
      }
    }
    return counts;
  }, [attempts]);

  if (loading) {
    return (
      <div className="app-shell">
        <div className="container" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="skeleton" style={{ height: 64, width: '100%' }} />
          <div className="grid-2">
            <div className="skeleton" style={{ height: 160 }} />
            <div className="skeleton" style={{ height: 160 }} />
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="app-shell" style={{ justifyContent: 'center', alignItems: 'center', padding: 20 }}>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="card"
          style={{ maxWidth: 440, width: '100%' }}
        >
          <span className="chip">GAT Verbal Studio</span>
          <h1 style={{ margin: '10px 0 6px', fontSize: '1.6rem' }}>
            Sign in with your name
          </h1>
          <p style={{ color: 'var(--md-sys-color-on-surface-variant)', marginTop: 0 }}>
            Your quiz history, mistake notebook, and study plan are saved locally in your browser with one-click JSON backup.
          </p>
          <form onSubmit={handleSignIn} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <input
              type="text"
              placeholder="Enter your name"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              required
              style={{
                padding: '11px 14px',
                borderRadius: 10,
                border: '1px solid var(--md-sys-color-outline)',
                backgroundColor: 'var(--md-sys-color-background)',
                fontSize: '1rem',
              }}
            />
            <button type="submit" className="btn btn-primary">
              Start Studying
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="display-font" style={{ fontWeight: 800, fontSize: '1.15rem' }}>
              ScholarGAT Verbal
            </span>
            <span className="chip">{profile.name}</span>
            <span className="chip">Streak: {profile.streakDays}d</span>
          </div>

          {!activeSession && (
            <nav className="nav-tabs">
              {(
                [
                  ['modules', 'Modules (14)'],
                  ['parts', '24-Q Parts'],
                  ['mocks', '48-Q Mocks'],
                  ['mistakes', `Mistakes (${mistakeList.length})`],
                  ['plan', 'Study Plan & History'],
                ] as [TabId, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  className={`nav-tab ${tab === id ? 'active' : ''}`}
                  onClick={() => setTab(id)}
                >
                  {label}
                </button>
              ))}
            </nav>
          )}

          {!activeSession && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                className={`btn ${timedMode ? 'btn-tonal' : ''}`}
                onClick={() => setTimedMode((t) => !t)}
              >
                {timedMode ? 'Timed: 1 min/Q' : 'Untimed Mode'}
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="container">
        {activeSession ? (
          <QuizRunner
            session={activeSession}
            onFinish={handleQuizFinish}
            onExit={() => setActiveSession(null)}
          />
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
            >
              {tab === 'modules' && (
                <div className="grid-2">
                  {gatBank.modules.map((mod) => {
                    const passes = moduleCompletionCounts[mod.id] ?? 0;
                    return (
                      <div key={mod.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                          <div>
                            <span className="chip">Module {mod.number}</span>
                            <h3 style={{ margin: '8px 0 2px' }}>{mod.title}</h3>
                            <span style={{ fontSize: '0.85rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                              {mod.questions.length} questions · Completed {passes}/3 times
                            </span>
                          </div>
                          <button
                            className="btn btn-primary"
                            onClick={() => setActiveSession(buildModuleQuiz(mod.id, timedMode))}
                          >
                            Full Quiz
                          </button>
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {(
                            [
                              'analogy',
                              'sentence_completion',
                              'contextual_error',
                              'reading',
                            ] as QuestionType[]
                          ).map((qt) => {
                            const count = mod.questions.filter((q) => q.type === qt).length;
                            if (count === 0) return null;
                            return (
                              <button
                                key={qt}
                                className="btn"
                                style={{ fontSize: '0.8rem', padding: '6px 10px' }}
                                onClick={() =>
                                  setActiveSession(buildModuleQuiz(mod.id, timedMode, qt))
                                }
                              >
                                {TYPE_LABELS[qt]} ({count})
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {tab === 'parts' && (
                <div className="grid-2">
                  {Array.from({ length: 14 }, (_, i) => (
                    <div key={i} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <span className="chip">Official ETEC Format</span>
                        <h3 style={{ margin: '8px 0 4px' }}>GAT Verbal Part {i + 1}</h3>
                        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                          24 questions · Grouped passages · {timedMode ? '24 min' : 'Untimed'}
                        </p>
                      </div>
                      <button
                        className="btn btn-primary"
                        onClick={() => setActiveSession(buildPart24(i, timedMode))}
                      >
                        Start Part
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {tab === 'mocks' && (
                <div className="grid-2">
                  {Array.from({ length: 17 }, (_, i) => (
                    <div key={i} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <span className="chip">Full Verbal Mock</span>
                        <h3 style={{ margin: '8px 0 4px' }}>Mock Test {i + 1}</h3>
                        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                          48 questions · Grouped passages · {timedMode ? '48 min' : 'Untimed'}
                        </p>
                      </div>
                      <button
                        className="btn btn-primary"
                        onClick={() => setActiveSession(buildMock48(i, timedMode))}
                      >
                        Start Mock
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {tab === 'mistakes' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className="card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                    <div>
                      <h2 style={{ margin: 0 }}>Mistake Notebook</h2>
                      <p style={{ margin: '4px 0 0', color: 'var(--md-sys-color-on-surface-variant)' }}>
                        {mistakeList.length} total missed questions · {repeatMistakes.length} missed 2+ times
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        className="btn"
                        disabled={repeatMistakes.length === 0}
                        onClick={() =>
                          setActiveSession(
                            buildMistakeQuiz(
                              repeatMistakes.map((m) => m.questionId),
                              timedMode,
                              true
                            )
                          )
                        }
                      >
                        Quiz Repeat Mistakes ({repeatMistakes.length})
                      </button>
                      <button
                        className="btn btn-primary"
                        disabled={mistakeList.length === 0}
                        onClick={() =>
                          setActiveSession(
                            buildMistakeQuiz(
                              mistakeList.map((m) => m.questionId),
                              timedMode,
                              false
                            )
                          )
                        }
                      >
                        Quiz All Mistakes ({mistakeList.length})
                      </button>
                    </div>
                  </div>

                  {mistakeList.length === 0 ? (
                    <div className="card">
                      <p style={{ margin: 0, color: 'var(--md-sys-color-on-surface-variant)' }}>
                        No mistakes logged yet. Any wrong answer during a quiz will appear here automatically.
                      </p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {mistakeList.map((m) => {
                        const q = questionsById[m.questionId];
                        if (!q) return null;
                        return (
                          <div key={m.questionId} className="card">
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                <span className={m.missCount >= 2 ? 'chip chip-danger' : 'chip'}>
                                  Missed {m.missCount}x
                                </span>
                                <span className="chip">{TYPE_LABELS[q.type]}</span>
                                <span className="chip">Module {q.moduleNumber}</span>
                              </div>
                              <span style={{ fontSize: '0.82rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                                Correct: {q.correctLabel}
                              </span>
                            </div>
                            <div
                              className="q-prompt"
                              dangerouslySetInnerHTML={{ __html: q.promptHtml || q.promptText }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {tab === 'plan' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className="card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                    <div>
                      <h2 style={{ margin: 0 }}>Adaptive Study Plan</h2>
                      <p style={{ margin: '4px 0 0', color: 'var(--md-sys-color-on-surface-variant)' }}>
                        Schedules all 14 modules (3 passes each), 14 parts, and 17 mock tests before your exam.
                      </p>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                      <label style={{ fontSize: '0.85rem' }}>
                        Exam Date:{' '}
                        <input
                          type="date"
                          value={examDateInput}
                          onChange={(e) => setExamDateInput(e.target.value)}
                          style={{ padding: '6px 8px', borderRadius: 8, border: '1px solid var(--md-sys-color-outline)' }}
                        />
                      </label>
                      <label style={{ fontSize: '0.85rem' }}>
                        Hours/Day:{' '}
                        <input
                          type="number"
                          min={1}
                          max={12}
                          value={dailyHoursInput}
                          onChange={(e) => setDailyHoursInput(Number(e.target.value))}
                          style={{ width: 60, padding: '6px 8px', borderRadius: 8, border: '1px solid var(--md-sys-color-outline)' }}
                        />
                      </label>
                      <button
                        className="btn btn-primary"
                        onClick={() => {
                          const next = generateStudyPlan(examDateInput, dailyHoursInput);
                          setPlan(next);
                          savePlan(next);
                        }}
                      >
                        Generate Plan
                      </button>
                    </div>
                  </div>

                  {plan && (
                    <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
                      <div>
                        <h3 style={{ margin: 0 }}>Plan Progress</h3>
                        <p style={{ margin: '4px 0 0', color: 'var(--md-sys-color-on-surface-variant)' }}>
                          {plan.tasks.filter((t) => t.completed).length} of {plan.tasks.length} tasks completed · Exam: {plan.examDate}
                        </p>
                      </div>
                      <ProgressRing
                        percent={
                          plan.tasks.length > 0
                            ? (plan.tasks.filter((t) => t.completed).length / plan.tasks.length) * 100
                            : 0
                        }
                      />
                    </div>
                  )}

                  {plan && (
                    <div className="card" style={{ maxHeight: 340, overflowY: 'auto' }}>
                      <h3 style={{ marginTop: 0 }}>Scheduled Tasks</h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {plan.tasks.slice(0, 60).map((t) => (
                          <div
                            key={t.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              padding: '8px 12px',
                              borderRadius: 8,
                              border: '1px solid var(--md-sys-color-outline)',
                              backgroundColor: t.completed
                                ? 'var(--md-sys-color-success-container)'
                                : 'transparent',
                            }}
                          >
                            <span>
                              <strong>Day {t.dayIndex}</strong> ({t.dateISO}) · {t.title}
                            </span>
                            <span className="chip">{t.completed ? 'Done' : `${t.estimatedMinutes}m`}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <TelemetryCharts attempts={attempts} />

                  <div className="card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                    <div>
                      <h3 style={{ margin: 0 }}>Backup & Restore</h3>
                      <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                        Export your history, mistakes, and study plan as JSON.
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button className="btn" onClick={handleExportJson}>
                        Export JSON
                      </button>
                      <label className="btn">
                        Import JSON
                        <input
                          type="file"
                          accept="application/json"
                          onChange={handleImportJson}
                          style={{ display: 'none' }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      <footer className="footer">
        <div className="footer-inner">
          <span>ScholarGAT Verbal Studio · 14 Modules · 799 Questions</span>
          <div style={{ display: 'flex', gap: 16 }}>
            <button
              className="btn"
              style={{ padding: '4px 10px', fontSize: '0.8rem' }}
              onClick={() => setLegalModal('tos')}
            >
              Terms of Service
            </button>
            <button
              className="btn"
              style={{ padding: '4px 10px', fontSize: '0.8rem' }}
              onClick={() => setLegalModal('privacy')}
            >
              Privacy Policy
            </button>
          </div>
        </div>
      </footer>

      {legalModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(28,27,24,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            zIndex: 50,
          }}
          onClick={() => setLegalModal(null)}
        >
          <div
            className="card"
            style={{ maxWidth: 500, width: '100%' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ marginTop: 0 }}>
              {legalModal === 'tos' ? 'Terms of Service' : 'Privacy Policy'}
            </h3>
            <p style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
              {legalModal === 'tos'
                ? 'ScholarGAT Verbal Studio is an educational practice tool. All quiz content is provided for personal study and exam preparation.'
                : 'All profile names, quiz attempts, mistake logs, and study plans are stored locally in your browser localStorage. No data is transmitted to any external server.'}
            </p>
            <button className="btn btn-primary" onClick={() => setLegalModal(null)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
