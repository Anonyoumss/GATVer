import { motion } from 'motion/react';
import type {
  MistakeRecord,
  PausedQuizState,
  QuizAttempt,
  StudyPlan,
  StudyTask,
  UserProfile,
} from '../types/gat';
import type { ModuleStat, ReadinessResult } from '../utils/stats';
import { gatBank } from '../utils/quizGenerator';
import { MaterialIcon } from './common/MaterialIcon';

function dayISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface HomeTabProps {
  profile: UserProfile;
  attempts: QuizAttempt[];
  mistakes: Record<string, MistakeRecord>;
  plan: StudyPlan | null;
  pausedList: PausedQuizState[];
  readiness: ReadinessResult;
  moduleStats: ModuleStat[];
  onOpenStreak: () => void;
  onResumePaused: (p: PausedQuizState) => void;
  onDiscardPaused: (sessionId: string) => void;
  onToggleTask: (taskId: string) => void;
  onStartTask: (task: StudyTask) => void;
  onOpenModule: (moduleId: string) => void;
  onStartModule: (moduleId: string) => void;
  onGoPlan: () => void;
  onGoMistakes: () => void;
}

export function HomeTab({
  profile,
  attempts,
  mistakes,
  plan,
  pausedList,
  readiness,
  moduleStats,
  onOpenStreak,
  onResumePaused,
  onDiscardPaused,
  onToggleTask,
  onStartTask,
  onOpenModule,
  onStartModule,
  onGoPlan,
  onGoMistakes,
}: HomeTabProps) {
  const todayISO = dayISO(new Date());
  const yesterdayISO = dayISO(new Date(Date.now() - 86400000));

  const missedTasks = plan
    ? plan.tasks.filter((t) => !t.completed && t.dateISO.slice(0, 10) < todayISO)
    : [];
  const todayTasks = plan
    ? plan.tasks.filter((t) => t.dateISO.slice(0, 10) === todayISO)
    : [];
  const upcomingTasks = plan
    ? plan.tasks.filter((t) => !t.completed && t.dateISO.slice(0, 10) > todayISO).slice(0, 3)
    : [];
  const doneToday = todayTasks.filter((t) => t.completed).length;

  // Modules to suggest: weakest readiness modules + modules with today's tasks.
  const suggestedIds = new Set<string>();
  readiness.weakest.slice(0, 3).forEach((w) => suggestedIds.add(w.moduleId));
  todayTasks.filter((t) => t.kind === 'module').forEach((t) => suggestedIds.add(t.targetId));
  const suggestions = [...suggestedIds]
    .map((id) => ({ mod: gatBank.modules.find((m) => m.id === id), stat: moduleStats.find((s) => s.moduleId === id) }))
    .filter((x): x is { mod: NonNullable<typeof x.mod>; stat: ModuleStat | undefined } => !!x.mod)
    .slice(0, 4);

  const hasActivityToday = attempts.some((a) => a.completedAt.slice(0, 10) === todayISO);
  const yesterdayActive = attempts.some((a) => a.completedAt.slice(0, 10) === yesterdayISO);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Big streak bar */}
      <motion.button
        type="button"
        className="card"
        onClick={onOpenStreak}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        whileTap={{ scale: 0.985 }}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          padding: '18px 20px',
          border: 'none',
          cursor: 'pointer',
          textAlign: 'left',
          background:
            'linear-gradient(120deg, color-mix(in srgb, var(--md-sys-color-primary) 14%, var(--md-sys-color-surface-container)), var(--md-sys-color-surface-container))',
        }}
      >
        <span
          style={{
            width: 56,
            height: 56,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            background: 'var(--md-sys-color-primary)',
            color: 'var(--md-sys-color-on-primary)',
            flexShrink: 0,
          }}
        >
          <MaterialIcon name="local_fire_department" size={30} filled />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: '1.5rem', fontWeight: 800, lineHeight: 1.1 }}>
            {profile.streakDays} day{profile.streakDays === 1 ? '' : 's'}
          </span>
          <span style={{ display: 'block', fontSize: '0.82rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
            {hasActivityToday
              ? 'Active today — keep the chain alive'
              : yesterdayActive
                ? 'Not active yet today'
                : 'Finish any quiz today to start a streak'}
            {' · '}
            <span style={{ color: 'var(--md-sys-color-primary)', fontWeight: 700 }}>tap for details</span>
          </span>
        </span>
        <MaterialIcon name="chevron_right" size={22} />
      </motion.button>

      {/* Paused tests */}
      {pausedList.length > 0 && (
        <motion.div
          className="card"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
        >
          <h3 style={{ margin: '0 0 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
            <MaterialIcon name="pause_circle" size={20} /> Paused Tests ({pausedList.length})
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {pausedList.map((p) => (
              <div
                key={p.session.id}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 14px',
                  borderRadius: 14,
                  backgroundColor: 'var(--md-sys-color-secondary-container)',
                  color: 'var(--md-sys-color-on-secondary-container)',
                }}
              >
                <div>
                  <strong>{p.session.title}</strong>
                  <div style={{ fontSize: '0.82rem' }}>
                    Paused {new Date(p.pausedAt).toLocaleString()} · Question {p.currentIdx + 1} of{' '}
                    {p.session.questions.length} · {Object.keys(p.answers).length} answered
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-primary" onClick={() => onResumePaused(p)}>
                    <MaterialIcon name="play_arrow" size={13} filled /> Resume
                  </button>
                  <button className="btn" onClick={() => onDiscardPaused(p.session.id)}>
                    Discard
                  </button>
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Today's plan tasks (missed first) */}
      {plan && (
        <motion.div
          className="card"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          style={{ padding: '14px 16px' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <MaterialIcon name="today" size={22} />
            <strong style={{ flex: 1 }}>Today's Tasks</strong>
            <span className="chip" style={{ color: 'var(--md-sys-color-primary)' }}>
              {doneToday}/{todayTasks.length}
            </span>
            {missedTasks.length > 0 && (
              <button className="chip chip-danger" style={{ border: 'none', cursor: 'pointer' }} onClick={onGoPlan}>
                {missedTasks.length} missed
              </button>
            )}
          </div>
          {missedTasks.length > 0 && (
            <p style={{ margin: '0 0 8px', fontSize: '0.8rem', color: 'var(--md-sys-color-error)', fontWeight: 600 }}>
              Clear your missed tasks from previous days first — they're waiting in Study Plan.
            </p>
          )}
          {todayTasks.length === 0 && upcomingTasks.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
              Nothing scheduled today — check the Study Plan.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {missedTasks.slice(0, 3).map((t) => (
                <TaskRow key={t.id} task={t} onToggle={onToggleTask} onStart={onStartTask} missed />
              ))}
              {todayTasks.map((t) => (
                <TaskRow key={t.id} task={t} onToggle={onToggleTask} onStart={onStartTask} />
              ))}
              {todayTasks.length === 0 && upcomingTasks.map((t) => (
                <TaskRow key={t.id} task={t} onToggle={onToggleTask} onStart={onStartTask} upcoming />
              ))}
              {(todayTasks.length > 4 || missedTasks.length > 3) && (
                <button className="btn btn-ghost" style={{ alignSelf: 'flex-start', padding: '4px 8px', fontSize: '0.8rem' }} onClick={onGoPlan}>
                  …and more in Study Plan
                </button>
              )}
            </div>
          )}
        </motion.div>
      )}

      {/* Suggested modules */}
      {suggestions.length > 0 && (
        <motion.div
          className="card"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 }}
        >
          <h3 style={{ margin: '0 0 4px' }}>Suggested for You</h3>
          <p style={{ margin: '0 0 10px', fontSize: '0.82rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
            Weakest modules and today's focus — open one and take it now.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {suggestions.map(({ mod, stat }) => (
              <div
                key={mod.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 12px',
                  borderRadius: 14,
                  border: '1px solid var(--md-sys-color-outline-variant)',
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                    Module {mod.number}: {mod.nickname ? `${mod.nickname} — ` : ''}{mod.title}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                    {stat?.lastAccuracy != null ? `Last ${stat.lastAccuracy}%` : 'Not started'}
                    {stat && stat.mistakes > 0 ? ` · ${stat.mistakes} mistakes` : ''}
                    {Object.keys(mistakes).length > 0 ? '' : ''}
                  </div>
                </div>
                <button className="btn btn-ghost" style={{ padding: '6px 10px', fontSize: '0.8rem' }} onClick={() => onOpenModule(mod.id)}>
                  Open
                </button>
                <button className="btn btn-tonal" style={{ padding: '6px 12px', fontSize: '0.8rem' }} onClick={() => onStartModule(mod.id)}>
                  <MaterialIcon name="play_arrow" size={13} filled /> Take
                </button>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Mistake nudge */}
      {Object.keys(mistakes).length > 0 && (
        <button
          className="card"
          onClick={onGoMistakes}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: '14px 16px',
            border: '1px solid var(--md-sys-color-outline-variant)',
            cursor: 'pointer',
            textAlign: 'left',
            background: 'var(--md-sys-color-surface-container)',
          }}
        >
          <MaterialIcon name="error" size={24} />
          <span style={{ flex: 1 }}>
            <strong>{Object.keys(mistakes).length} logged mistake{Object.keys(mistakes).length === 1 ? '' : 's'}</strong>
            <span style={{ display: 'block', fontSize: '0.82rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
              Review them before they become repeats
            </span>
          </span>
          <MaterialIcon name="chevron_right" size={20} />
        </button>
      )}
    </div>
  );
}

function TaskRow({
  task,
  onToggle,
  onStart,
  missed = false,
  upcoming = false,
}: {
  task: StudyTask;
  onToggle: (id: string) => void;
  onStart: (t: StudyTask) => void;
  missed?: boolean;
  upcoming?: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '8px 10px',
        borderRadius: 12,
        backgroundColor: missed
          ? 'color-mix(in srgb, var(--md-sys-color-error) 8%, transparent)'
          : 'var(--md-sys-color-surface-container)',
        opacity: upcoming ? 0.75 : 1,
      }}
    >
      <TaskCheckboxLocal checked={task.completed} onToggle={() => onToggle(task.id)} label={task.title} />
      <span
        style={{
          flex: 1,
          fontSize: '0.86rem',
          minWidth: 0,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          textDecoration: task.completed ? 'line-through' : 'none',
          color: task.completed ? 'var(--md-sys-color-on-surface-variant)' : 'inherit',
        }}
      >
        {missed && <span style={{ color: 'var(--md-sys-color-error)', fontWeight: 700, marginRight: 6 }}>MISSED</span>}
        {upcoming && <span style={{ color: 'var(--md-sys-color-on-surface-variant)', fontWeight: 700, marginRight: 6 }}>UPCOMING</span>}
        {task.title}
      </span>
      <button className="btn btn-tonal" style={{ padding: '4px 10px', fontSize: '0.78rem' }} onClick={() => onStart(task)}>
        <MaterialIcon name="play_arrow" size={13} filled /> Start
      </button>
    </div>
  );
}

function TaskCheckboxLocal({ checked, onToggle, label }: { checked: boolean; onToggle: () => void; label: string }) {
  return (
    <motion.button
      type="button"
      className="task-check"
      onClick={onToggle}
      aria-pressed={checked}
      aria-label={label}
      whileTap={{ scale: 0.82 }}
    >
      <motion.span
        className="task-check-box"
        animate={{
          backgroundColor: checked ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-surface-container-highest)',
          borderColor: checked ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-outline-variant)',
        }}
        transition={{ type: 'spring', stiffness: 500, damping: 28 }}
      >
        <motion.span
          className="task-check-mark"
          initial={false}
          animate={{ scale: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
          transition={{ type: 'spring', stiffness: 600, damping: 22 }}
        >
          <MaterialIcon name="check" size={14} filled />
        </motion.span>
      </motion.span>
    </motion.button>
  );
}
