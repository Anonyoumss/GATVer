import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type {
  AppSettings,
  ColorPalette,
  MistakeRecord,
  PausedQuizState,
  QuestionType,
  QuizAttempt,
  QuizSession,
  StudyPlan,
  StudyTask,
  ThemeMode,
  UserProfile,
} from './types/gat';
import {
  buildMistakeQuiz,
  buildMock48,
  buildModuleQuiz,
  buildPart24,
  buildReviewQuiz,
  buildRetakeSession,
  gatBank,
  questionsById,
  TYPE_LABELS,
} from './utils/quizGenerator';
import {
  computeModuleAnalytics,
  computeModuleStats,
  computeQuestionStats,
  computeReadiness,
  computeTopicStats,
  computeTrend,
  computeTypeStats,
  statusColor,
  statusLabel,
} from './utils/stats';
import { ModuleDetail } from './components/ModuleDetail';
import { PdfReader } from './components/PdfReader';
import {
  exportAllData,
  importAllData,
  loadAttempts,
  loadMistakes,
  loadPausedQuiz,
  loadPausedQuizzes,
  loadPlan,
  loadProfile,
  loadSettings,
  removePausedQuiz,
  saveAttempts,
  saveMistakes,
  savePausedQuiz,
  savePausedQuizzes,
  savePlan,
  saveProfile,
  saveSettings,
  upsertPausedQuiz,
  type ExportBundle,
} from './utils/storage';
import {
  backendEnabled,
  deviceUid,
  flushQueue,
  pullAll,
  syncAttempt,
  syncMistakes,
  syncPlan,
  syncProfile,
  track,
} from './utils/backend';
import {
  autoCheckPlanTasks,
  generateAiStudyPlan,
  generateStudyPlan,
} from './utils/studyPlan';
import { QuizRunner, type QuizComparison } from './components/QuizRunner';
import { maybeNotify } from './utils/reminders';
import { allActiveDates, currentStreak, longestStreak, recordActiveDay } from './utils/streak';
import { MaterialIcon } from './components/common/MaterialIcon';
import { HistoryPanel } from './components/HistoryPanel';
import { HomeTab } from './components/HomeTab';
import { M3Select, M3DateField } from './components/M3';
import { BarChart, DonutChart, HBars, TrendChart } from './components/StatsCharts';
import { ProgressRing } from './components/ProgressRing';
import { GEMINI_MODELS, OPENAI_MODELS, DEFAULT_GEMINI_MODEL, DEFAULT_OPENAI_MODEL, testAiConnection, generateMistakeStory, getQuestionHint } from './utils/ai';

type TabId = 'home' | 'modules' | 'parts' | 'mocks' | 'plan' | 'mistakes' | 'history' | 'stats' | 'settings' | 'reader';

const NAV_ITEMS: { id: TabId; label: string; icon: string }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'modules', label: 'Modules', icon: 'menu_book' },
  { id: 'parts', label: 'GAT Sections', icon: 'list' },
  { id: 'mocks', label: 'Mock Tests', icon: 'sports_score' },
  { id: 'plan', label: 'Study Plan', icon: 'checklist' },
  { id: 'mistakes', label: 'Mistakes', icon: 'error' },
  { id: 'history', label: 'Previous Tests', icon: 'history_edu' },
  { id: 'stats', label: 'Statistics', icon: 'bar_chart' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

function TaskCheckbox({ checked, onToggle, label }: { checked: boolean; onToggle: () => void; label: string }) {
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

export function App() {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [tab, setTab] = useState<TabId>('home');
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);
  const [timedMode, setTimedMode] = useState(true);
  const [activeSession, setActiveSession] = useState<QuizSession | null>(null);
  const [resumeState, setResumeState] = useState<PausedQuizState | null>(null);
  const [pausedList, setPausedList] = useState<PausedQuizState[]>([]);

  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [mistakes, setMistakes] = useState<Record<string, MistakeRecord>>({});
  const [plan, setPlan] = useState<StudyPlan | null>(null);
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const autoSyncGistId = useRef(settings.githubGistId);

  const [examDateInput, setExamDateInput] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 12);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [startDateInput, setStartDateInput] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [dailyHoursInput, setDailyHoursInput] = useState(2);
  const [openPlanDays, setOpenPlanDays] = useState<Set<number> | null>(null);
  const [mistakeHints, setMistakeHints] = useState<Record<string, { loading: boolean; text?: string; err?: string }>>({});
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [mistakeModuleFilter, setMistakeModuleFilter] = useState<string>('all');
  const [mistakeCountFilter, setMistakeCountFilter] = useState<'all' | 'once' | 'repeat'>('all');
  const [mistakePicks, setMistakePicks] = useState<Record<string, string>>({});
  const [mistakeChecked, setMistakeChecked] = useState<Set<string>>(new Set());
  const [statsPeriod, setStatsPeriod] = useState<'all' | 'day' | 'week' | 'month'>('all');
  const [statsView, setStatsView] = useState<'trend' | 'bars' | 'donut'>('trend');

  const [showMoreSheet, setShowMoreSheet] = useState(false);
  const [showStreakInfo, setShowStreakInfo] = useState(false);
  const [settingsSection, setSettingsSection] = useState<string | null>(null);
  const [readerCode, setReaderCode] = useState('');
  const [readerMsg, setReaderMsg] = useState('');
  const [mistakeStory, setMistakeStory] = useState<string | null>(null);
  const [mistakeStoryLoading, setMistakeStoryLoading] = useState(false);
  const [mistakeStoryErr, setMistakeStoryErr] = useState<string | null>(null);
  // Desktop (sidebar layout) shows every settings section on one page.
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 861px)').matches
  );
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 861px)');
    const fn = () => setIsDesktop(mq.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  const settingsAll = isDesktop && settingsSection === null;
  const [legalModal, setLegalModal] = useState<'tos' | 'privacy' | null>(null);
  const [gistStatus, setGistStatus] = useState<string | null>(null);
  const [aiTestStatus, setAiTestStatus] = useState<string | null>(null);
  const [aiTesting, setAiTesting] = useState(false);

  useEffect(() => {
    const resolveTheme = () => {
      if (settings.theme === 'system') {
        return window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light';
      }
      return settings.theme;
    };
    document.documentElement.setAttribute('data-theme', resolveTheme());
    document.documentElement.setAttribute('data-palette', settings.palette);
    saveSettings(settings);

    if (settings.theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = () => {
        document.documentElement.setAttribute('data-theme', mq.matches ? 'dark' : 'light');
      };
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
  }, [settings]);

  useEffect(() => {
    const existing = loadProfile();
    const next: UserProfile = existing ?? {
      createdAt: new Date().toISOString(),
      streakDays: 0,
      lastActiveDate: null,
    };
    if (!existing) saveProfile(next);
    setProfile(next);
    setAttempts(loadAttempts());
    setMistakes(loadMistakes());
    setPlan(loadPlan());
    setPausedList(loadPausedQuizzes());
    const t = window.setTimeout(() => setLoading(false), 200);
    return () => window.clearTimeout(t);
  }, []);

  // PWA install: let the browser show its own install UI (address-bar icon /
  // mini-infobar). No in-app banner — install guidance lives in Settings → About.

  // Reset settings sub-page when switching tabs.
  useEffect(() => {
    setSettingsSection(null);
  }, [tab]);

  // Study reminders: re-check state periodically while the app is open.
  useEffect(() => {
    if (!settings.remindersEnabled) return;
    const fire = () =>
      maybeNotify(true, { pausedQuizzes: pausedList, attempts, profile, plan });
    fire();
    const id = window.setInterval(fire, 30 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [settings.remindersEnabled, pausedList, attempts, profile, plan]);

  // Backend: flush queued analytics + pull remote sync once on mount.
  const syncedRef = useRef(false);
  useEffect(() => {
    if (syncedRef.current) return;
    syncedRef.current = true;
    track(settings, 'app_open');
    void flushQueue(settings);
    if (!backendEnabled(settings)) return;
    void pullAll(settings).then((snap) => {
      if (!snap) return;
      if (snap.attempts.length > 0) {
        setAttempts((prev) => {
          const seen = new Set(prev.map((a) => a.id));
          const merged = [...prev, ...snap.attempts.filter((a) => !seen.has(a.id))];
          merged.sort((a, b) => b.completedAt.localeCompare(a.completedAt));
          saveAttempts(merged);
          return merged;
        });
      }
      setMistakes((prev) => {
        const next = { ...prev };
        let changed = false;
        for (const [qid, m] of Object.entries(snap.mistakes)) {
          const cur = next[qid];
          if (!cur || m.missCount > cur.missCount ||
              (m.missCount === cur.missCount && m.lastMissedAt > cur.lastMissedAt)) {
            next[qid] = m;
            changed = true;
          }
        }
        if (changed) saveMistakes(next);
        return changed ? next : prev;
      });
      setPlan((prev) => {
        if (!snap.plan) return prev;
        if (!prev || (snap.plan.createdAt ?? '') > (prev.createdAt ?? '')) {
          savePlan(snap.plan);
          return snap.plan;
        }
        return prev;
      });
      setProfile((prev) => {
        if (!snap.profile || prev) return prev;
        saveProfile(snap.profile);
        return snap.profile;
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // GitHub Gist pull: merge remote backup once on mount so progress made on
  // another device (e.g. the Android app) shows up here.
  const gistPulledRef = useRef(false);
  useEffect(() => {
    if (gistPulledRef.current) return;
    gistPulledRef.current = true;
    const token = settings.githubToken.trim();
    const gistId = settings.githubGistId.trim();
    if (!token || !gistId || typeof fetch === 'undefined') return;
    void (async () => {
      try {
        const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${token}`,
          },
        });
        if (!res.ok) return;
        const gist = await res.json();
        const entry = Object.values(gist?.files ?? {}).find(
          (f) => (f as { filename?: string }).filename?.startsWith('gatver-backup')
        ) as { content?: string } | undefined;
        if (!entry?.content) return;
        const bundle = JSON.parse(entry.content) as ExportBundle & {
          mistakes?: Record<string, MistakeRecord> | MistakeRecord[];
          pausedQuizzes?: PausedQuizState[];
        };
        // Normalize mistakes: Android older builds exported a list, web a map.
        const mistakesMap: Record<string, MistakeRecord> = Array.isArray(bundle.mistakes)
          ? Object.fromEntries(bundle.mistakes.map((m) => [m.questionId, m]))
          : (bundle.mistakes ?? {});

        if (Array.isArray(bundle.attempts) && bundle.attempts.length > 0) {
          setAttempts((prev) => {
            const seen = new Set(prev.map((a) => a.id));
            const merged = [...prev, ...bundle.attempts!.filter((a) => !seen.has(a.id))];
            merged.sort((a, b) => b.completedAt.localeCompare(a.completedAt));
            saveAttempts(merged);
            return merged;
          });
        }
        setMistakes((prev) => {
          const next = { ...prev };
          let changed = false;
          for (const [qid, m] of Object.entries(mistakesMap)) {
            const cur = next[qid];
            if (!cur || m.missCount > cur.missCount ||
                (m.missCount === cur.missCount && m.lastMissedAt > cur.lastMissedAt)) {
              next[qid] = m;
              changed = true;
            }
          }
          if (changed) saveMistakes(next);
          return changed ? next : prev;
        });
        setPlan((prev) => {
          if (!bundle.plan) return prev;
          if (!prev || (bundle.plan.createdAt ?? '') > (prev.createdAt ?? '')) {
            savePlan(bundle.plan);
            return bundle.plan;
          }
          return prev;
        });
        if (bundle.profile) {
          setProfile((prev) => {
            // Keep the newer streak/profile by activeDates length + streakDays.
            const remoteBetter =
              !prev ||
              (bundle.profile!.streakDays ?? 0) > (prev.streakDays ?? 0) ||
              (bundle.profile!.activeDates?.length ?? 0) > (prev.activeDates?.length ?? 0);
            if (remoteBetter) {
              saveProfile(bundle.profile!);
              return bundle.profile!;
            }
            return prev;
          });
        }
        if (Array.isArray(bundle.pausedQuizzes) && bundle.pausedQuizzes.length > 0) {
          setPausedList((prev) => {
            const seen = new Set(prev.map((p) => p.session.id));
            const merged = [...bundle.pausedQuizzes!.filter((p) => !seen.has(p.session.id)), ...prev];
            savePausedQuizzes(merged);
            return merged;
          });
        }
      } catch {
        /* offline or gist unavailable — stay local */
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (activeSession) {
      track(settings, 'quiz_start', { kind: activeSession.kind, title: activeSession.title });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSession]);

  function handlePauseQuiz(state: PausedQuizState) {
    const list = upsertPausedQuiz(state);
    setPausedList(list);
    setActiveSession(null);
    setResumeState(null);
  }

  function handleResumePaused(p: PausedQuizState) {
    setResumeState(p);
    setActiveSession(p.session);
  }

  function handleDiscardPaused(sessionId: string) {
    setPausedList(removePausedQuiz(sessionId));
  }

  function handleQuizFinish(attempt: QuizAttempt) {
    if (activeSession) {
      setPausedList(removePausedQuiz(activeSession.id));
    }
    setResumeState(null);

    const nextAttempts = [attempt, ...attempts];
    setAttempts(nextAttempts);
    saveAttempts(nextAttempts);
    syncAttempt(settings, attempt);
    track(settings, 'quiz_finish', {
      kind: attempt.kind,
      accuracy: attempt.accuracy,
      total: attempt.totalQuestions,
      correct: attempt.correctCount,
    });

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
    syncMistakes(settings, nextMistakes);

    if (profile) {
      const nextProf = recordActiveDay(profile);
      setProfile(nextProf);
      saveProfile(nextProf);
      syncProfile(settings, nextProf);
    }

    const nextPlan = autoCheckPlanTasks(plan, attempt);
    if (nextPlan) {
      setPlan(nextPlan);
      savePlan(nextPlan);
      syncPlan(settings, nextPlan);
    }
  }

  function handleStartPlanTask(task: StudyTask) {
    if (task.kind === 'module') {
      setActiveSession(buildModuleQuiz(task.targetId, timedMode));
    } else if (task.kind === 'part24') {
      const idx = Math.max(0, Number(task.targetId) - 1);
      setActiveSession(buildPart24(idx, timedMode));
    } else if (task.kind === 'mock48') {
      const idx = Math.max(0, Number(task.targetId) - 1);
      setActiveSession(buildMock48(idx, timedMode));
    } else if (task.kind === 'mistakes') {
      const ids = Object.keys(mistakes);
      if (ids.length > 0) {
        setActiveSession(buildMistakeQuiz(ids, timedMode, false));
      }
    }
  }

  function handleToggleTask(taskId: string) {
    if (!plan) return;
    const nextPlan: StudyPlan = {
      ...plan,
      tasks: plan.tasks.map((t) =>
        t.id === taskId ? { ...t, completed: !t.completed } : t
      ),
    };
    setPlan(nextPlan);
    savePlan(nextPlan);
    syncPlan(settings, nextPlan);
  }

  async function handleGenerateAiPlan() {
    if (!settings.aiApiKey.trim()) {
      setAiError('Add your Gemini or OpenAI API key in Settings first (saved locally only).');
      return;
    }
    setAiError(null);
    setAiLoading(true);
    try {
      const next = await generateAiStudyPlan(
        settings.aiProvider,
        settings.aiModel,
        settings.aiApiKey.trim(),
        examDateInput,
        dailyHoursInput,
        attempts,
        mistakes,
        startDateInput
      );
      setPlan(next);
      savePlan(next);
      syncPlan(settings, next);
      track(settings, 'ai_plan');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI plan generation failed.');
    } finally {
      setAiLoading(false);
    }
  }

  async function handleSyncToGist() {
    if (!settings.githubToken.trim()) {
      setGistStatus('Enter a GitHub Personal Access Token (gist scope) first.');
      return;
    }
    setGistStatus('Syncing...');
    const payload = exportAllData();
    const files = {
      'gatver-backup.json': {
        content: JSON.stringify(payload, null, 2),
      },
    };
    try {
      const url = settings.githubGistId.trim()
        ? `https://api.github.com/gists/${settings.githubGistId.trim()}`
        : 'https://api.github.com/gists';
      const method = settings.githubGistId.trim() ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${settings.githubToken.trim()}`,
        },
        body: JSON.stringify({
          description: 'GATVer Backup',
          public: false,
          files,
        }),
      });
      if (!res.ok) throw new Error(`GitHub API ${res.status}`);
      const data = await res.json();
      if (data.id && data.id !== settings.githubGistId) {
        setSettings((s) => ({ ...s, githubGistId: data.id }));
      }
      setGistStatus(`Synced to Gist (${data.id}).`);
    } catch (err) {
      setGistStatus(err instanceof Error ? err.message : 'Sync failed.');
    }
  }

  useEffect(() => {
    const gistId = settings.githubGistId.trim();
    const token = settings.githubToken.trim();
    const destinationAlreadyConfigured = gistId && autoSyncGistId.current.trim() === gistId;
    autoSyncGistId.current = gistId;
    if (!token || !gistId) return;

    const syncWhenOnline = () => {
      if (navigator.onLine) void handleSyncToGist();
    };
    window.addEventListener('online', syncWhenOnline);
    if (destinationAlreadyConfigured) syncWhenOnline();
    return () => window.removeEventListener('online', syncWhenOnline);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.githubToken, settings.githubGistId]);

  // Debounced auto-push: whenever syncable data changes, upload the merged
  // state so the Android app and other devices stay in sync.
  const autoPushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPushedKey = useRef('');
  useEffect(() => {
    if (!settings.githubToken.trim() || !settings.githubGistId.trim()) return;
    const key = `${attempts.length}:${mistakes && Object.keys(mistakes).length}:${plan?.createdAt ?? ''}:${pausedList.length}`;
    if (key === lastPushedKey.current) return;
    lastPushedKey.current = key;
    if (autoPushTimer.current) clearTimeout(autoPushTimer.current);
    autoPushTimer.current = setTimeout(() => {
      if (navigator.onLine) void handleSyncToGist();
    }, 4000);
    return () => { if (autoPushTimer.current) clearTimeout(autoPushTimer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempts, mistakes, plan, pausedList, settings.githubToken, settings.githubGistId]);

  function handleExportJson() {
    const bundle = exportAllData();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gatver-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    track(settings, 'export');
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
        setPausedList(loadPausedQuizzes());
        track(settings, 'import');
      } catch {
        alert('Invalid backup JSON file.');
      }
    };
    reader.readAsText(file);
  }

  const mistakeList = useMemo(
    () => Object.values(mistakes).sort((a, b) => b.missCount - a.missCount),
    [mistakes]
  );

  const filteredMistakes = useMemo(() => {
    return mistakeList.filter((m) => {
      const q = questionsById[m.questionId];
      if (!q) return false;
      if (mistakeModuleFilter !== 'all' && q.moduleId !== mistakeModuleFilter) {
        return false;
      }
      if (mistakeCountFilter === 'once' && m.missCount !== 1) return false;
      if (mistakeCountFilter === 'repeat' && m.missCount < 2) return false;
      return true;
    });
  }, [mistakeList, mistakeModuleFilter, mistakeCountFilter]);

  async function handleMistakeStory() {
    setMistakeStoryLoading(true);
    setMistakeStoryErr(null);
    try {
      const items = mistakeList.slice(0, 25).map((m) => {
        const q = questionsById[m.questionId];
        return {
          question: q?.promptText ?? m.questionId,
          type: q?.type ?? 'question',
          picked: m.lastSelectedLabel,
          correct: q?.correctLabel ?? '—',
          misses: m.missCount,
        };
      });
      setMistakeStory(
        await generateMistakeStory(settings.aiProvider, settings.aiModel, settings.aiApiKey, items)
      );
    } catch (err) {
      setMistakeStoryErr(err instanceof Error ? err.message : 'Could not generate story.');
    } finally {
      setMistakeStoryLoading(false);
    }
  }

  async function handleMistakeHint(questionId: string) {
    const q = questionsById[questionId];
    if (!q) return;
    setMistakeHints((prev) => ({ ...prev, [questionId]: { loading: true } }));
    try {
      const text = await getQuestionHint(settings.aiProvider, settings.aiModel, settings.aiApiKey, q);
      setMistakeHints((prev) => ({ ...prev, [questionId]: { loading: false, text } }));
    } catch (err) {
      setMistakeHints((prev) => ({
        ...prev,
        [questionId]: { loading: false, err: err instanceof Error ? err.message : 'Hint failed.' },
      }));
    }
  }

  function buildMistakesHtml(items: typeof mistakeList): string {
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const rows = items
      .map((m) => {
        const q = questionsById[m.questionId];
        if (!q) return '';
        const choices = q.choices
          .map(
            (c) =>
              `<div class="choice${c.label === q.correctLabel ? ' correct' : ''}"><b>${c.label})</b> ${esc(c.text)}</div>`
          )
          .join('');
        return `<div class="q"><div class="meta">${esc(TYPE_LABELS[q.type])} · Module ${q.moduleNumber} · Missed ${m.missCount}x · Last pick: ${esc(m.lastSelectedLabel)}</div>
<div class="prompt">${q.promptHtml || esc(q.promptText)}</div>
<div class="choices">${choices}</div>
<div class="answer">Correct answer: <b>${q.correctLabel}</b>${q.note ? ` — <span class="note">${esc(q.note)}</span>` : ''}</div></div>`;
      })
      .join('\n');
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>GATVer Mistakes</title>
<style>
body{font-family:system-ui,-apple-system,sans-serif;max-width:800px;margin:24px auto;padding:0 16px;color:#1b1b1f;background:#fff}
h1{font-size:1.4rem}.q{border:1px solid #ddd;border-radius:12px;padding:14px;margin:12px 0;page-break-inside:avoid}
.meta{font-size:.75rem;color:#666;margin-bottom:6px}.prompt{font-weight:600;margin-bottom:8px}
.choices{display:flex;flex-direction:column;gap:4px;margin:8px 0}.choice{padding:6px 10px;border-radius:8px;background:#f4f4f5}
.choice.correct{background:#d3f9d8;font-weight:700}.answer{font-size:.85rem;color:#137333}
.note{color:#b3261e;font-size:.8rem}.err-word{text-decoration:underline wavy #b3261e}
@media print{body{margin:0}.q{border-color:#999}}
</style></head><body>
<h1>GATVer — Mistake Notebook (${items.length} questions)</h1>
<p>Exported ${new Date().toLocaleString()} · Correct answers shown for offline review.</p>
${rows}
</body></html>`;
  }

  function handleExportMistakes() {
    const html = buildMistakesHtml(mistakeList);
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gatver-mistakes-${new Date().toISOString().slice(0, 10)}.html`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handlePrintMistakes() {
    const html = buildMistakesHtml(mistakeList);
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(html);
    w.document.close();
    w.focus();
    w.print();
  }

  const moduleCompletionCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const att of attempts) {
      if (att.kind === 'module' && att.moduleId) {
        counts[att.moduleId] = (counts[att.moduleId] ?? 0) + 1;
      }
    }
    return counts;
  }, [attempts]);

  const periodAttempts = useMemo(() => {
    if (statsPeriod === 'all') return attempts;
    const days = statsPeriod === 'day' ? 1 : statsPeriod === 'week' ? 7 : 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return attempts.filter((a) => new Date(a.completedAt).getTime() >= cutoff);
  }, [attempts, statsPeriod]);

  const weekActivity = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      const key = d.toISOString().slice(0, 10);
      const questions = attempts
        .filter((a) => a.completedAt.slice(0, 10) === key)
        .reduce((s, a) => s + a.totalQuestions, 0);
      return {
        label: d.toLocaleDateString(undefined, { weekday: 'short' }),
        questions,
        active: questions > 0,
      };
    });
  }, [attempts]);

  const statsSummary = useMemo(() => {
    const totalQuestions = periodAttempts.reduce((acc, a) => acc + a.totalQuestions, 0);
    const totalCorrect = periodAttempts.reduce((acc, a) => acc + a.correctCount, 0);
    const totalSeconds = periodAttempts.reduce((acc, a) => acc + a.durationSeconds, 0);
    const avgAccuracy =
      totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
    return {
      totalQuestions,
      totalCorrect,
      totalSeconds,
      avgAccuracy,
    };
  }, [periodAttempts]);

  const formatDuration = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m ${s}s`;
  };

  const moduleStats = useMemo(
    () => computeModuleStats(periodAttempts, mistakes),
    [periodAttempts, mistakes]
  );
  const typeStats = useMemo(
    () => computeTypeStats(periodAttempts, mistakes),
    [periodAttempts, mistakes]
  );
  const topicStats = useMemo(() => computeTopicStats(periodAttempts), [periodAttempts]);
  const trendData = useMemo(() => computeTrend(periodAttempts), [periodAttempts]);
  const readiness = useMemo(() => computeReadiness(moduleStats), [moduleStats]);
  const questionStats = useMemo(() => computeQuestionStats(attempts), [attempts]);

  const periodCorrectIncorrect = useMemo(() => {
    const correct = periodAttempts.reduce((s, a) => s + a.correctCount, 0);
    const total = periodAttempts.reduce((s, a) => s + a.totalQuestions, 0);
    return { correct, incorrect: Math.max(0, total - correct) };
  }, [periodAttempts]);

  const masterySummary = useMemo(() => {
    return {
      mastered: moduleStats.filter((s) => s.status === 'mastered').length,
      good: moduleStats.filter((s) => s.status === 'good').length,
      review: moduleStats.filter((s) => s.status === 'needs-review' || s.status === 'retake').length,
      unseen: moduleStats.filter((s) => s.status === 'unseen').length,
    };
  }, [moduleStats]);

  // Best/last scores per part24 and mock48 for card badges (attempts are newest-first).
  const partMockScores = useMemo(() => {
    const parts = new Map<number, { best: number; last: number; count: number }>();
    const mocks = new Map<number, { best: number; last: number; count: number }>();
    for (const a of attempts) {
      const target = a.kind === 'part24' ? parts : a.kind === 'mock48' ? mocks : null;
      const idx = a.kind === 'part24' ? a.partIndex : a.mockIndex;
      if (!target || idx == null) continue;
      const cur = target.get(idx);
      if (!cur) target.set(idx, { best: a.accuracy, last: a.accuracy, count: 1 });
      else target.set(idx, { best: Math.max(cur.best, a.accuracy), last: cur.last, count: cur.count + 1 });
    }
    return { parts, mocks };
  }, [attempts]);

  const sessionComparison = useMemo((): QuizComparison | null => {
    if (!activeSession) return null;
    const matches = attempts.filter(
      (a) =>
        a.kind === activeSession.kind &&
        a.moduleId === activeSession.moduleId &&
        a.typeFilter === activeSession.typeFilter &&
        a.partIndex === activeSession.partIndex &&
        a.mockIndex === activeSession.mockIndex
    );
    if (matches.length === 0) {
      return { previousAttempts: 0, lastAccuracy: null, bestAccuracy: null };
    }
    return {
      previousAttempts: matches.length,
      lastAccuracy: matches[0].accuracy,
      bestAccuracy: Math.max(...matches.map((m) => m.accuracy)),
    };
  }, [activeSession, attempts]);

  const PRIMARY_TABS: TabId[] = ['home', 'modules', 'parts', 'mocks', 'plan'];
  const moreIsActive = NAV_ITEMS.some((i) => !PRIMARY_TABS.includes(i.id) && i.id === tab);
  const navItems = useMemo(
    () =>
      settings.readerUnlocked
        ? [...NAV_ITEMS, { id: 'reader' as TabId, label: 'Reader', icon: 'menu_book' }]
        : NAV_ITEMS,
    [settings.readerUnlocked]
  );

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

  return (
    <div className="layout-with-sidebar">
      <aside className="sidebar">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span className="display-font" style={{ fontWeight: 800, fontSize: '1.25rem' }}>
              GATVer
            </span>
            <button
              className="chip chip-primary"
              onClick={() => setShowStreakInfo(true)}
              style={{ border: 'none', cursor: 'pointer', color: 'var(--md-sys-color-primary)' }}
              data-tip="View streak details"
            >
              <MaterialIcon name="local_fire_department" size={14} filled /> {profile.streakDays}d
            </button>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
            GAT Verbal Studio
          </div>

          {!activeSession && (
            <nav className="nav-tabs">
              {navItems.map((item) => {
                const active = tab === item.id;
                const count =
                  item.id === 'mistakes'
                    ? ` (${mistakeList.length})`
                    : item.id === 'history'
                      ? ` (${attempts.length})`
                      : '';
                return (
                  <button
                    key={item.id}
                    className={`nav-tab ${active ? 'active' : ''}`}
                    onClick={() => setTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    data-tip={item.label}
                  >
                    {active && (
                      <motion.span
                        layoutId="sidebar-nav-pill"
                        className="nav-pill"
                        transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                      />
                    )}
                    <MaterialIcon name={item.icon} size={20} filled={active} />
                    <span className="nav-tab-label">
                      {item.label}
                      {count}
                    </span>
                  </button>
                );
              })}
            </nav>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {!activeSession && (
            <button
              className={`btn ${timedMode ? 'btn-tonal' : ''}`}
              onClick={() => setTimedMode((t) => !t)}
              style={{ width: '100%' }}
              data-tip={timedMode ? 'Timed mode: 1 minute per question' : 'Untimed practice mode'}
            >
              <MaterialIcon name="timer" size={16} filled={timedMode} /> {timedMode ? 'Timed (1m/Q)' : 'Untimed'}
            </button>
          )}
          <button
            className="btn btn-ghost"
            onClick={() =>
              setSettings((s) => ({
                ...s,
                theme:
                  s.theme === 'system' ? 'light' : s.theme === 'light' ? 'dark' : 'system',
              }))
            }
            style={{ width: '100%', justifyContent: 'flex-start' }}
            data-tip="Quick theme: System → Light → Dark"
          >
            <MaterialIcon
              name={
                settings.theme === 'system'
                  ? 'brightness_auto'
                  : settings.theme === 'light'
                    ? 'light_mode'
                    : 'dark_mode'
              }
              size={16}
            />
            Theme: {settings.theme === 'system' ? 'Auto' : settings.theme === 'light' ? 'Light' : 'Dark'}
          </button>
        </div>
      </aside>

      <div className="main-area">
      <main className="container">
        {activeSession ? (
          <QuizRunner
            session={activeSession}
            settings={settings}
            initialPausedState={resumeState}
            comparison={sessionComparison}
            questionStats={questionStats}
            onPause={handlePauseQuiz}
            onFinish={handleQuizFinish}
            onExit={() => {
              setActiveSession(null);
              setResumeState(null);
            }}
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
              {tab === 'home' && (
                <HomeTab
                  profile={profile}
                  attempts={attempts}
                  mistakes={mistakes}
                  plan={plan}
                  pausedList={pausedList}
                  readiness={readiness}
                  moduleStats={computeModuleStats(attempts, mistakes)}
                  onOpenStreak={() => setShowStreakInfo(true)}
                  onResumePaused={handleResumePaused}
                  onDiscardPaused={handleDiscardPaused}
                  onToggleTask={handleToggleTask}
                  onStartTask={handleStartPlanTask}
                  onOpenModule={(id) => setSelectedModuleId(id)}
                  onStartModule={(id) => setActiveSession(buildModuleQuiz(id, timedMode))}
                  onGoPlan={() => setTab('plan')}
                  onGoMistakes={() => setTab('mistakes')}
                />
              )}

              {tab === 'modules' && (
                selectedModuleId ? (
                  (() => {
                    const mod = gatBank.modules.find((m) => m.id === selectedModuleId);
                    if (!mod) return null;
                    return (
                      <ModuleDetail
                        module={mod}
                        analytics={computeModuleAnalytics(mod.id, attempts, questionStats)}
                        timedMode={timedMode}
                        onBack={() => setSelectedModuleId(null)}
                        onStart={(typeFilter) =>
                          setActiveSession(buildModuleQuiz(mod.id, timedMode, typeFilter))
                        }
                      />
                    );
                  })()
                ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="card"
                    style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}
                  >
                    <div>
                      <h2 style={{ margin: 0 }}>Module Mastery</h2>
                      <p style={{ margin: '4px 0 0', color: 'var(--md-sys-color-on-surface-variant)', fontSize: '0.88rem' }}>
                        {masterySummary.mastered}/14 mastered · {masterySummary.review} need retakes · {masterySummary.unseen} not started — retake anything under 70%.
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <span className="chip" style={{ color: 'var(--md-sys-color-success)' }}>{masterySummary.mastered} Mastered</span>
                      <span className="chip" style={{ color: 'var(--md-sys-color-primary)' }}>{masterySummary.good} Good</span>
                      <span className="chip chip-danger">{masterySummary.review} Need Work</span>
                      <span className="chip">{masterySummary.unseen} Unseen</span>
                    </div>
                  </motion.div>
                <div className="grid-2">
                  {gatBank.modules.map((mod) => {
                    const stat = moduleStats.find((s) => s.moduleId === mod.id);
                    const passes = moduleCompletionCounts[mod.id] ?? 0;
                    return (
                      <motion.div
                        key={mod.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25 }}
                        className="card"
                        style={{ display: 'flex', flexDirection: 'column', gap: 12, cursor: 'pointer' }}
                        onClick={() => setSelectedModuleId(mod.id)}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                          <div>
                            <span className="chip">Module {mod.number}</span>
                            {stat && stat.status !== 'unseen' && (
                              <span
                                className="chip"
                                style={{ marginLeft: 6, color: statusColor(stat.status), borderColor: statusColor(stat.status) }}
                              >
                                {statusLabel(stat.status)}
                              </span>
                            )}
                            {mod.nickname && (
                              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--md-sys-color-primary)', marginTop: 6 }}>
                                {mod.nickname}
                              </div>
                            )}
                            <h3 style={{ margin: '4px 0 2px' }}>{mod.title}</h3>
                            <span style={{ fontSize: '0.85rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                              {mod.questions.length} questions · Completed {passes}/3 times
                              {stat?.lastAccuracy != null && ` · Last ${stat.lastAccuracy}% · Best ${stat.bestAccuracy}%`}
                              {stat && stat.mistakes > 0 && ` · ${stat.mistakes} mistakes`}
                            </span>
                          </div>
                          <button
                            className="btn btn-primary"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedModuleId(mod.id);
                            }}
                          >
                            <MaterialIcon name="menu_book" size={14} filled /> Open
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
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveSession(buildModuleQuiz(mod.id, timedMode, qt));
                                }}
                              >
                                {TYPE_LABELS[qt]} ({count})
                              </button>
                            );
                          })}
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
                </div>
                )
              )}

              {tab === 'parts' && (
                <div className="grid-2">
                  {Array.from({ length: 14 }, (_, i) => (
                    <div key={i} className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <span className="chip">Official ETEC Format</span>
                        <h3 style={{ margin: '8px 0 4px' }}>GAT Verbal Section {i + 1}</h3>
                        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                          24 questions · Grouped passages · {timedMode ? '24 min' : 'Untimed'}
                          {partMockScores.parts.get(i) && (
                            <span style={{ color: 'var(--md-sys-color-primary)', fontWeight: 600 }}>
                              {' '}· Best {partMockScores.parts.get(i)!.best}% · Last {partMockScores.parts.get(i)!.last}%
                            </span>
                          )}
                        </p>
                      </div>
                      <button
                        className="btn btn-primary"
                        onClick={() => setActiveSession(buildPart24(i, timedMode))}
                      >
                        <MaterialIcon name="play_arrow" size={14} filled /> Start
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
                        <h3 style={{ margin: '8px 0 4px' }}>Mock Exam {i + 1}</h3>
                        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                          48 questions · Grouped passages · {timedMode ? '48 min' : 'Untimed'}
                          {partMockScores.mocks.get(i) && (
                            <span style={{ color: 'var(--md-sys-color-primary)', fontWeight: 600 }}>
                              {' '}· Best {partMockScores.mocks.get(i)!.best}% · Last {partMockScores.mocks.get(i)!.last}%
                            </span>
                          )}
                        </p>
                      </div>
                      <button
                        className="btn btn-primary"
                        onClick={() => setActiveSession(buildMock48(i, timedMode))}
                      >
                        <MaterialIcon name="play_arrow" size={14} filled /> Start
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
                        Filter by module or repeat count and launch a targeted review quiz.
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <M3Select
                        value={mistakeModuleFilter}
                        onChange={setMistakeModuleFilter}
                        options={[
                          { value: 'all', label: 'All Modules' },
                          ...gatBank.modules.map((m) => ({
                            value: m.id,
                            label: `Module ${m.number}: ${m.nickname ? `${m.nickname} — ` : ''}${m.title}`,
                          })),
                        ]}
                      />
                      <M3Select
                        value={mistakeCountFilter}
                        onChange={(v) => setMistakeCountFilter(v as 'all' | 'once' | 'repeat')}
                        options={[
                          { value: 'all', label: 'All Mistakes' },
                          { value: 'once', label: 'Missed Once (1x)' },
                          { value: 'repeat', label: 'Repeat Mistakes (2+)' },
                        ]}
                      />
                      <button
                        className="btn"
                        disabled={mistakeList.length === 0}
                        onClick={handleExportMistakes}
                        data-tip="Download mistakes as an HTML file for offline review"
                      >
                        <MaterialIcon name="download" size={14} /> HTML
                      </button>
                      <button
                        className="btn"
                        disabled={mistakeList.length === 0}
                        onClick={handlePrintMistakes}
                        data-tip="Open print view — save as PDF"
                      >
                        <MaterialIcon name="print" size={14} /> PDF
                      </button>
                      <button
                        className="btn btn-tonal"
                        disabled={attempts.length === 0}
                        onClick={() => setActiveSession(buildReviewQuiz(attempts, mistakes, timedMode))}
                        data-tip="24 questions weighted to your weakest and least-practiced items"
                      >
                        <MaterialIcon name="bedtime" size={14} filled /> Test Night Review
                      </button>
                      <button
                        className="btn btn-tonal"
                        disabled={mistakeChecked.size === 0}
                        onClick={() =>
                          setActiveSession(
                            buildMistakeQuiz([...mistakeChecked], timedMode, false)
                          )
                        }
                      >
                        <MaterialIcon name="playlist_add" size={14} filled /> Quiz Selected ({mistakeChecked.size})
                      </button>
                      <button
                        className="btn btn-primary"
                        disabled={filteredMistakes.length === 0}
                        onClick={() =>
                          setActiveSession(
                            buildMistakeQuiz(
                              filteredMistakes.map((m) => m.questionId),
                              timedMode,
                              mistakeCountFilter === 'repeat'
                            )
                          )
                        }
                      >
                        <MaterialIcon name="play_arrow" size={14} filled /> Quiz Filtered ({filteredMistakes.length})
                      </button>
                    </div>
                  </div>

                  {mistakeList.length > 0 && (
                    <div className="card">
                      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                        <div>
                          <h3 style={{ margin: 0 }}>Your Mistake Story</h3>
                          <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                            AI turns your most-missed questions into a short story about your weak patterns.
                          </p>
                        </div>
                        <button className="btn btn-tonal" onClick={handleMistakeStory} disabled={mistakeStoryLoading}>
                          <MaterialIcon name="auto_stories" size={15} />{mistakeStoryLoading ? ' Writing…' : mistakeStory ? ' Regenerate' : 'Generate story'}
                        </button>
                      </div>
                      {mistakeStoryErr && <div style={{ marginTop: 8, fontSize: '0.82rem', color: 'var(--md-sys-color-error)' }}>{mistakeStoryErr}</div>}
                      {mistakeStory && (
                        <p style={{ margin: '10px 0 0', fontSize: '0.9rem', lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>{mistakeStory}</p>
                      )}
                    </div>
                  )}

                  {filteredMistakes.length === 0 ? (
                    <div className="card">
                      <p style={{ margin: 0, color: 'var(--md-sys-color-on-surface-variant)' }}>
                        No mistakes match this filter.
                      </p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {filteredMistakes.map((m) => {
                        const q = questionsById[m.questionId];
                        if (!q) return null;
                        const pick = mistakePicks[m.questionId];
                        const checked = mistakeChecked.has(m.questionId);
                        return (
                          <div key={m.questionId} className="card">
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 8, alignItems: 'center' }}>
                              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setMistakeChecked((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(m.questionId)) next.delete(m.questionId);
                                      else next.add(m.questionId);
                                      return next;
                                    })
                                  }
                                  aria-label={`Select ${m.questionId} for quiz`}
                                />
                                <span className={m.missCount >= 2 ? 'chip chip-danger' : 'chip'}>
                                  Missed {m.missCount}x
                                </span>
                                <span className="chip">{TYPE_LABELS[q.type]}</span>
                                <span className="chip">Module {q.moduleNumber}</span>
                                {pick && (
                                  <span className={pick === q.correctLabel ? 'chip' : 'chip chip-danger'}>
                                    {pick === q.correctLabel ? 'Correct!' : `Wrong (ans: ${q.correctLabel})`}
                                  </span>
                                )}
                              </div>
                              <span style={{ fontSize: '0.82rem', color: 'var(--md-sys-color-on-surface-variant)', display: 'flex', alignItems: 'center', gap: 8 }}>
                                Last pick: {m.lastSelectedLabel}
                                <button
                                  className="btn btn-ghost"
                                  style={{ padding: '2px 8px', fontSize: '0.78rem' }}
                                  disabled={!settings.aiApiKey.trim() || mistakeHints[m.questionId]?.loading}
                                  onClick={() => handleMistakeHint(m.questionId)}
                                  data-tip={settings.aiApiKey.trim() ? 'AI hint for this question' : 'Add an AI key in Settings first'}
                                >
                                  <MaterialIcon name="lightbulb" size={14} />
                                  {mistakeHints[m.questionId]?.loading ? 'Hint…' : 'Hint'}
                                </button>
                              </span>
                            </div>
                            <div
                              className="q-prompt"
                              dangerouslySetInnerHTML={{ __html: q.promptHtml || q.promptText }}
                            />
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
                              {q.choices.map((ch) => {
                                const isCorrect = ch.label === q.correctLabel;
                                const isPicked = pick === ch.label;
                                const revealed = pick !== undefined;
                                return (
                                  <button
                                    key={ch.label}
                                    onClick={() =>
                                      setMistakePicks((prev) =>
                                        prev[m.questionId] ? prev : { ...prev, [m.questionId]: ch.label }
                                      )
                                    }
                                    disabled={revealed}
                                    style={{
                                      textAlign: 'left',
                                      padding: '10px 12px',
                                      borderRadius: 12,
                                      border: 'none',
                                      backgroundColor: revealed && isCorrect
                                        ? 'var(--md-sys-color-success-container)'
                                        : revealed && isPicked
                                        ? 'var(--md-sys-color-error-container)'
                                        : isPicked
                                        ? 'var(--md-sys-color-primary-container)'
                                        : 'var(--md-sys-color-surface-container-high)',
                                      color: 'var(--md-sys-color-on-surface)',
                                      cursor: revealed ? 'default' : 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: 10,
                                      fontSize: '0.9rem',
                                    }}
                                  >
                                    <span
                                      style={{
                                        width: 26,
                                        height: 26,
                                        borderRadius: 8,
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontWeight: 700,
                                        fontSize: '0.8rem',
                                        background: 'var(--md-sys-color-surface-container-highest)',
                                        flexShrink: 0,
                                      }}
                                    >
                                      {ch.label}
                                    </span>
                                    <span>{ch.text}</span>
                                  </button>
                                );
                              })}
                            </div>
                            {pick === undefined && (
                              <p style={{ margin: '8px 0 0', fontSize: '0.78rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                                Answer it yourself first — the correct choice is revealed after you pick.
                              </p>
                            )}
                            {mistakeHints[m.questionId]?.text && (
                              <div
                                className="card"
                                style={{
                                  marginTop: 10,
                                  padding: '10px 12px',
                                  background: 'var(--md-sys-color-tertiary-container, var(--md-sys-color-surface-container))',
                                  fontSize: '0.85rem',
                                  lineHeight: 1.55,
                                }}
                              >
                                <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <MaterialIcon name="lightbulb" size={15} /> AI Hint
                                </strong>
                                <p style={{ margin: '6px 0 0', whiteSpace: 'pre-wrap' }}>{mistakeHints[m.questionId].text}</p>
                              </div>
                            )}
                            {mistakeHints[m.questionId]?.err && (
                              <p style={{ margin: '8px 0 0', fontSize: '0.78rem', color: 'var(--md-sys-color-error)' }}>
                                {mistakeHints[m.questionId].err}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {tab === 'plan' && (() => {
                const todayISO = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
                const dayGroups = plan
                  ? Array.from(
                      plan.tasks.reduce((map, task) => {
                        const list = map.get(task.dayIndex) ?? [];
                        list.push(task);
                        map.set(task.dayIndex, list);
                        return map;
                      }, new Map<number, StudyTask[]>())
                    ).sort((a, b) => a[0] - b[0])
                  : [];
                const missedTasks = plan
                  ? plan.tasks.filter((t) => !t.completed && t.dateISO.slice(0, 10) < todayISO)
                  : [];
                const defaultOpenDay = (() => {
                  const todayGroup = dayGroups.find(([, ts]) => ts.some((t) => t.dateISO.slice(0, 10) === todayISO));
                  if (todayGroup) return todayGroup[0];
                  const nextGroup = dayGroups.find(([, ts]) => ts.some((t) => t.dateISO.slice(0, 10) >= todayISO));
                  return nextGroup?.[0] ?? dayGroups[0]?.[0] ?? null;
                })();
                const isDayOpen = (dayIdx: number) =>
                  openPlanDays ? openPlanDays.has(dayIdx) : dayIdx === defaultOpenDay;
                const toggleDay = (dayIdx: number) => {
                  setOpenPlanDays((prev) => {
                    const base = prev ?? new Set(dayGroups.filter(([d]) => d === defaultOpenDay).map(([d]) => d));
                    const next = new Set(base);
                    if (next.has(dayIdx)) next.delete(dayIdx); else next.add(dayIdx);
                    return next;
                  });
                };
                return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className="card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                    <div>
                      <h2 style={{ margin: 0 }}>Adaptive Spaced-Repetition Plan</h2>
                      <p style={{ margin: '4px 0 0', color: 'var(--md-sys-color-on-surface-variant)' }}>
                        Spaces 3 passes of every module across your timeline, interleaves sections, mocks, and mistake reviews.
                      </p>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                      <M3DateField label="Start" value={startDateInput} onChange={setStartDateInput} max={examDateInput} />
                      <M3DateField label="Exam" value={examDateInput} onChange={setExamDateInput} min={startDateInput} />
                      <M3Select
                        label="Hours/Day"
                        value={String(dailyHoursInput)}
                        onChange={(v) => setDailyHoursInput(Number(v))}
                        options={[1, 2, 3, 4, 5, 6, 8, 10, 12].map((h) => ({ value: String(h), label: `${h}h` }))}
                      />
                      <button
                        className="btn btn-primary"
                        onClick={() => {
                          const next = generateStudyPlan(
                            examDateInput,
                            dailyHoursInput,
                            attempts,
                            mistakes,
                            startDateInput
                          );
                          setPlan(next);
                          savePlan(next);
                          syncPlan(settings, next);
                        }}
                      >
                        Generate Spaced Plan
                      </button>
                      <button
                        className="btn btn-tonal"
                        disabled={aiLoading}
                        onClick={handleGenerateAiPlan}
                      >
                        {aiLoading ? 'Generating...' : 'Generate with AI'}
                      </button>
                    </div>
                    {aiError && (
                      <div style={{ width: '100%', color: 'var(--md-sys-color-error)', fontSize: '0.85rem' }}>
                        {aiError}
                      </div>
                    )}
                  </div>

                  {plan && (
                    <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
                      <div>
                        <h3 style={{ margin: 0 }}>
                          Plan Progress ({plan.generatedBy === 'ai' ? 'AI Tailored' : 'Spaced Repetition'})
                        </h3>
                        <p style={{ margin: '4px 0 0', color: 'var(--md-sys-color-on-surface-variant)' }}>
                          {plan.tasks.filter((t) => t.completed).length} of {plan.tasks.length} tasks completed · {plan.startDate ?? '—'} → Exam: {plan.examDate}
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

                  {plan && missedTasks.length > 0 && (
                    <motion.div
                      className="card"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      style={{ border: '1.5px solid var(--md-sys-color-error)' }}
                    >
                      <h3 style={{ margin: '0 0 4px', color: 'var(--md-sys-color-error)', display: 'flex', alignItems: 'center', gap: 8 }}>
                        <MaterialIcon name="warning" size={20} /> Missed Parts ({missedTasks.length})
                      </h3>
                      <p style={{ margin: '0 0 10px', fontSize: '0.82rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                        These tasks were due before today and aren't done — clear them first, then continue with today's tasks.
                      </p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {missedTasks.map((t) => (
                          <div
                            key={t.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              flexWrap: 'wrap',
                              gap: 10,
                              padding: '10px 12px',
                              borderRadius: 10,
                              border: '1px solid var(--md-sys-color-outline)',
                              backgroundColor: 'var(--md-sys-color-surface)',
                            }}
                          >
                            <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', flex: 1, minWidth: 0 }}>
                              <TaskCheckbox checked={t.completed} onToggle={() => handleToggleTask(t.id)} label={`Toggle ${t.title}`} />
                              <span style={{ fontWeight: 500 }}>
                                {t.title}
                                <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--md-sys-color-error)', fontWeight: 600 }}>
                                  was due {t.dateISO}
                                </span>
                              </span>
                            </label>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span className="chip">{t.estimatedMinutes}m</span>
                              <button
                                className="btn btn-primary"
                                style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                                onClick={() => handleStartPlanTask(t)}
                              >
                                <MaterialIcon name="play_arrow" size={13} filled /> Start
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}

                  {plan && dayGroups.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {dayGroups.map(([dayIdx, dayTasks], gi) => {
                        const dateISO = dayTasks[0]?.dateISO ?? '';
                        const isToday = dateISO.slice(0, 10) === todayISO;
                        const isPast = dateISO.slice(0, 10) < todayISO;
                        const missedHere = dayTasks.filter((t) => !t.completed && isPast).length;
                        const open = isDayOpen(dayIdx);
                        const label = isToday
                          ? `Today · ${dateISO}`
                          : dateISO
                            ? new Date(`${dateISO}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
                            : `Day ${dayIdx}`;
                        return (
                          <motion.div
                            key={dayIdx}
                            className="card"
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: Math.min(gi, 12) * 0.03 }}
                            style={{ padding: open ? 16 : '12px 16px' }}
                          >
                            <button
                              type="button"
                              onClick={() => toggleDay(dayIdx)}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                width: '100%',
                                border: 'none',
                                background: 'transparent',
                                padding: 0,
                                cursor: 'pointer',
                                color: 'inherit',
                                font: 'inherit',
                                textAlign: 'left',
                              }}
                              aria-expanded={open}
                            >
                              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <MaterialIcon
                                  name={open ? 'expand_less' : 'expand_more'}
                                  size={20}
                                  style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
                                />
                                <span style={{ fontWeight: 800, fontSize: '0.98rem', color: isToday ? 'var(--md-sys-color-primary)' : 'inherit' }}>
                                  {label}
                                </span>
                                {isPast && missedHere > 0 && (
                                  <span className="chip chip-danger" style={{ fontSize: '0.72rem' }}>{missedHere} missed</span>
                                )}
                              </span>
                              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <span className="chip">
                                  {dayTasks.filter((t) => t.completed).length}/{dayTasks.length} done
                                </span>
                              </span>
                            </button>
                            {open && (
                              <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{ duration: 0.18 }}
                                style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}
                              >
                                {dayTasks.map((t) => (
                                  <div
                                    key={t.id}
                                    style={{
                                      display: 'flex',
                                      justifyContent: 'space-between',
                                      alignItems: 'center',
                                      flexWrap: 'wrap',
                                      gap: 10,
                                      padding: '10px 12px',
                                      borderRadius: 10,
                                      border: '1px solid var(--md-sys-color-outline)',
                                      backgroundColor: t.completed
                                        ? 'var(--md-sys-color-success-container)'
                                        : 'var(--md-sys-color-surface)',
                                    }}
                                  >
                                    <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', flex: 1, minWidth: 0 }}>
                                      <TaskCheckbox checked={t.completed} onToggle={() => handleToggleTask(t.id)} label={`Toggle ${t.title}`} />
                                      <span
                                        onClick={() => handleToggleTask(t.id)}
                                        style={{ textDecoration: t.completed ? 'line-through' : 'none', fontWeight: 500, color: t.completed ? 'var(--md-sys-color-on-surface-variant)' : 'inherit' }}
                                      >
                                        {t.title}
                                      </span>
                                    </label>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                      <span className="chip">{t.estimatedMinutes}m</span>
                                      <button
                                        className="btn btn-primary"
                                        style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                                        onClick={() => handleStartPlanTask(t)}
                                      >
                                        <MaterialIcon name="play_arrow" size={13} filled /> Start
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </motion.div>
                            )}
                          </motion.div>
                        );
                      })}
                    </div>
                  )}
                </div>
                );
              })()}

              {tab === 'stats' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="card"
                    style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 18, padding: '16px 20px' }}
                  >
                    <div style={{ position: 'relative', width: 84, height: 84, flexShrink: 0 }}>
                      <svg viewBox="0 0 84 84" width="84" height="84">
                        <circle cx="42" cy="42" r="34" fill="none" stroke="var(--md-sys-color-surface-container-high)" strokeWidth="9" />
                        <circle
                          cx="42" cy="42" r="34" fill="none"
                          stroke={readiness.score >= 75 ? 'var(--md-sys-color-primary)' : readiness.score >= 50 ? 'var(--md-sys-color-tertiary, #7a5800)' : 'var(--md-sys-color-error)'}
                          strokeWidth="9" strokeLinecap="round"
                          strokeDasharray={`${(readiness.score / 100) * 213.6} 213.6`}
                          transform="rotate(-90 42 42)"
                        />
                      </svg>
                      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                        <strong style={{ fontSize: '1.25rem' }}>{readiness.score}</strong>
                      </div>
                    </div>
                    <div style={{ flex: 1, minWidth: 200 }}>
                      <h3 style={{ margin: '0 0 4px' }}>Exam Readiness</h3>
                      <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                        {readiness.label} · based on {readiness.attemptedModules}/{readiness.totalModules} modules attempted,
                        weighted by your logged mistakes per topic.
                      </p>
                      {readiness.weakest.length > 0 && (
                        <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {readiness.weakest.map((w) => (
                            <span key={w.moduleId} className="chip" style={{ fontSize: '0.75rem' }}>
                              Focus: M{w.moduleNumber} {w.title.length > 22 ? `${w.title.slice(0, 22)}…` : w.title}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                  <div className="grid-4">
                    <div className="card">
                      <span className="chip">Questions Answered</span>
                      <h2 style={{ margin: '10px 0 0', fontSize: '1.8rem' }}>
                        {statsSummary.totalQuestions}
                      </h2>
                    </div>
                    <div className="card">
                      <span className="chip">Average Accuracy</span>
                      <h2 style={{ margin: '10px 0 0', fontSize: '1.8rem' }}>
                        {statsSummary.avgAccuracy}%
                      </h2>
                    </div>
                    <div className="card">
                      <span className="chip">Active Study Time</span>
                      <h2 style={{ margin: '10px 0 0', fontSize: '1.8rem' }}>
                        {formatDuration(statsSummary.totalSeconds)}
                      </h2>
                    </div>
                    <div className="card">
                      <span className="chip">Logged Mistakes</span>
                      <h2 style={{ margin: '10px 0 0', fontSize: '1.8rem' }}>
                        {mistakeList.length}
                      </h2>
                    </div>
                  </div>

                  <div className="card" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--md-sys-color-on-surface-variant)', marginBottom: 4 }}>Period</div>
                        <div className="segmented">
                          {(['day', 'week', 'month', 'all'] as const).map((p) => (
                            <button key={p} className={statsPeriod === p ? 'active' : ''} onClick={() => setStatsPeriod(p)}>
                              {p === 'all' ? 'All Time' : p[0].toUpperCase() + p.slice(1)}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--md-sys-color-on-surface-variant)', marginBottom: 4 }}>Chart View</div>
                        <div className="segmented">
                          {(['trend', 'bars', 'donut'] as const).map((v) => (
                            <button key={v} className={statsView === v ? 'active' : ''} onClick={() => setStatsView(v)}>
                              {v === 'trend' ? 'Trend' : v === 'bars' ? 'Bars' : 'Donut'}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--md-sys-color-on-surface-variant)', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className={`pulse-dot`} style={{ width: 8, height: 8, borderRadius: '50%', backgroundColor: 'var(--md-sys-color-primary)' }} />
                      {backendEnabled(settings) ? 'Sync active' : 'Progress saved locally — enable GitHub Gist sync in Settings → Backup & Sync'}
                      <button
                        className="btn"
                        style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                        data-tip="Your anonymous device ID — same ID syncs your data across devices"
                        onClick={() => {
                          void navigator.clipboard?.writeText(deviceUid());
                        }}
                      >
                        ID: {deviceUid().slice(0, 8)}…
                      </button>
                    </div>
                  </div>

                  <div className="card">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 6 }}>
                      <h3 style={{ margin: 0 }}>Last 7 Days</h3>
                      <span style={{ fontSize: '0.78rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                        Questions answered per day
                      </span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 8 }}>
                      {weekActivity.map((day, i) => (
                        <motion.div
                          key={day.label + i}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.05 }}
                          style={{
                            padding: '10px 4px',
                            borderRadius: 14,
                            textAlign: 'center',
                            backgroundColor: day.active
                              ? 'var(--md-sys-color-primary-container)'
                              : 'var(--md-sys-color-surface-container-low, var(--md-sys-color-surface-container))',
                            color: day.active
                              ? 'var(--md-sys-color-on-primary-container)'
                              : 'var(--md-sys-color-on-surface-variant)',
                          }}
                        >
                          <div style={{ fontSize: '0.7rem', fontWeight: 700 }}>{day.label}</div>
                          <MaterialIcon
                            name={day.active ? 'check_circle' : 'circle'}
                            size={18}
                            filled={day.active}
                            style={{ color: day.active ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-outline)', margin: '4px 0' }}
                          />
                          <div style={{ fontSize: '0.72rem', fontWeight: 700 }}>{day.questions}</div>
                        </motion.div>
                      ))}
                    </div>
                  </div>

                  <div className="grid-2">
                    <div className="card">
                      <h3 style={{ marginTop: 0 }}>
                        {statsView === 'trend' ? 'Accuracy Trend' : statsView === 'bars' ? 'Accuracy per Session' : 'Correct vs Incorrect'}
                      </h3>
                      {statsView === 'trend' && <TrendChart data={trendData} />}
                      {statsView === 'bars' && (
                        <BarChart
                          data={periodAttempts.slice(0, 14).reverse().map((a) => ({
                            label: a.title.length > 14 ? `${a.title.slice(0, 14)}…` : a.title,
                            value: a.accuracy,
                            hint: `${a.title}: ${a.accuracy}%`,
                          }))}
                        />
                      )}
                      {statsView === 'donut' && (
                        <DonutChart
                          data={[
                            { label: 'Correct', value: periodCorrectIncorrect.correct, color: 'var(--md-sys-color-success)' },
                            { label: 'Incorrect', value: periodCorrectIncorrect.incorrect, color: 'var(--md-sys-color-error)' },
                          ]}
                        />
                      )}
                    </div>
                    <div className="card">
                      <h3 style={{ marginTop: 0 }}>Performance by Question Type</h3>
                      <BarChart
                        data={typeStats.map((t) => ({
                          label: t.label,
                          value: t.accuracy ?? 0,
                          hint: `${t.label}: ${t.accuracy ?? '—'}% · ${t.answered} answered · ${t.mistakes} mistakes`,
                        }))}
                      />
                    </div>
                  </div>

                  <div className="grid-2">
                    <div className="card">
                      <h3 style={{ marginTop: 0 }}>Last Score per Module</h3>
                      <BarChart
                        data={moduleStats.map((s) => ({
                          label: `M${s.moduleNumber}`,
                          value: s.lastAccuracy ?? 0,
                          hint: `${s.title}: last ${s.lastAccuracy ?? '—'}% · best ${s.bestAccuracy ?? '—'}% · ${s.mistakes} mistakes`,
                        }))}
                      />
                    </div>
                    <div className="card">
                      <h3 style={{ marginTop: 0 }}>Questions Practiced by Topic</h3>
                      <HBars
                        data={topicStats.slice(0, 12).map((t) => ({ label: t.label, value: t.count }))}
                        color="var(--md-sys-color-primary)"
                      />
                    </div>
                  </div>

                  <div className="grid-2">
                    <div className="card">
                      <h3 style={{ marginTop: 0 }}>Answer Distribution by Type</h3>
                      <DonutChart
                        data={typeStats.map((t) => ({ label: t.label, value: t.answered }))}
                      />
                    </div>
                    <div className="card">
                      <h3 style={{ marginTop: 0 }}>Mistakes per Module</h3>
                      <HBars
                        data={moduleStats
                          .filter((s) => s.mistakes > 0)
                          .sort((a, b) => b.mistakes - a.mistakes)
                          .slice(0, 12)
                          .map((s) => ({
                            label: `M${s.moduleNumber} ${s.title}`,
                            value: s.mistakes,
                            color: 'var(--md-sys-color-error)',
                          }))}
                      />
                      {moduleStats.every((s) => s.mistakes === 0) && (
                        <p style={{ margin: 0, color: 'var(--md-sys-color-on-surface-variant)', fontSize: '0.85rem' }}>
                          No mistakes logged yet — nice.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="card">
                    <h3 style={{ marginTop: 0 }}>Session History</h3>
                    {attempts.length === 0 ? (
                      <p style={{ margin: 0, color: 'var(--md-sys-color-on-surface-variant)' }}>
                        No completed sessions yet.
                      </p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {attempts.slice(0, 25).map((att) => (
                          <div
                            key={att.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              padding: '10px 12px',
                              borderRadius: 8,
                              border: '1px solid var(--md-sys-color-outline)',
                            }}
                          >
                            <div>
                              <strong>{att.title}</strong>
                              <div style={{ fontSize: '0.8rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                                {new Date(att.completedAt).toLocaleString()} · Time: {formatDuration(att.durationSeconds)}
                              </div>
                            </div>
                            <span className="chip">
                              <MaterialIcon name="task_alt" size={13} /> {att.correctCount}/{att.totalQuestions} ({att.accuracy}%)
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'history' && (
                <HistoryPanel
                  attempts={attempts}
                  mistakes={mistakes}
                  pausedList={pausedList}
                  onResumePaused={handleResumePaused}
                  onDiscardPaused={handleDiscardPaused}
                  onDelete={(id) => {
                    const next = attempts.filter((a) => a.id !== id);
                    setAttempts(next);
                    saveAttempts(next);
                  }}
                  onRetake={(att) => {
                    try {
                      setActiveSession(buildRetakeSession(att, timedMode));
                    } catch {
                      // unknown/empty session — ignore
                    }
                  }}
                />
              )}

              {tab === 'reader' && settings.readerUnlocked && <PdfReader />}

              {tab === 'settings' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {settingsSection === null && !settingsAll ? (
                    <div className="card settings-menu">
                      <div style={{ padding: '10px 14px 6px' }}>
                        <h2 style={{ margin: 0 }}>Settings</h2>
                        <p style={{ margin: '4px 0 0', color: 'var(--md-sys-color-on-surface-variant)', fontSize: '0.85rem' }}>
                          Appearance, profile, AI, reminders, sync, and backups.
                        </p>
                      </div>
                      {(
                        [
                          ['appearance', 'palette', 'Appearance', 'Theme and color palette'],
                          ['quiz', 'timer', 'Quiz Defaults', 'Timed or untimed practice'],
                          ['profile', 'edit', 'Profile', 'Display name and device ID'],
                          ['ai', 'auto_awesome', 'AI Features', 'Gemini / OpenAI hints and plans'],
                          ['reminders', 'notifications', 'Reminders', 'Daily motivational study nudge'],
                          ['backup', 'download', 'Backup & Sync', 'Export, import, GitHub Gist'],
                          ['reader', 'lock', 'Reader Access', 'Code-locked interactive question reader'],
                          ['about', 'info', 'About', 'Version and app info'],
                        ] as [string, string, string, string][]
                      ).map(([id, icon, title, sub]) => (
                        <button
                          key={id}
                          className="settings-row"
                          onClick={() => setSettingsSection(id)}
                        >
                          <span className="settings-row-icon">
                            <MaterialIcon name={icon} size={20} />
                          </span>
                          <span className="settings-row-text">
                            <strong>{title}</strong>
                            <small>{sub}</small>
                          </span>
                          <MaterialIcon name="chevron_right" size={20} />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div
                      className="card"
                      style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 760, margin: '0 auto', width: '100%' }}
                    >
                      {!settingsAll && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <button className="btn btn-ghost" onClick={() => setSettingsSection(null)} style={{ padding: '6px 10px' }}>
                          <MaterialIcon name="arrow_back" size={16} /> Back
                        </button>
                        <h2 style={{ margin: 0 }}>
                          {settingsSection === 'appearance' && 'Appearance'}
                          {settingsSection === 'quiz' && 'Quiz Defaults'}
                          {settingsSection === 'profile' && 'Profile'}
                          {settingsSection === 'ai' && 'AI Features'}
                          {settingsSection === 'reminders' && 'Reminders'}
                          {settingsSection === 'backup' && 'Backup & Sync'}
                          {settingsSection === 'reader' && 'Reader Access'}
                          {settingsSection === 'about' && 'About'}
                        </h2>
                      </div>
                      )}

                      {settingsAll && <h3 style={{ margin: '14px 0 0', paddingTop: 14, borderTop: '1px solid var(--md-sys-color-outline-variant)' }}>Appearance</h3>}
                      {(settingsSection === 'appearance' || settingsAll) && (
                        <>
                          <div>
                            <strong style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                              <MaterialIcon name="brightness_auto" size={16} />Theme
                            </strong>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                              {(
                                [
                                  ['system', 'brightness_auto', 'Auto (System)'],
                                  ['light', 'light_mode', 'Light'],
                                  ['dark', 'dark_mode', 'Dark'],
                                ] as [ThemeMode, string, string][]
                              ).map(([id, icon, label]) => (
                                <button
                                  key={id}
                                  className={`btn ${settings.theme === id ? 'btn-primary' : ''}`}
                                  onClick={() => setSettings((s) => ({ ...s, theme: id }))}
                                >
                                  <MaterialIcon name={icon} size={15} filled={settings.theme === id} /> {label}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div>
                            <strong style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                              <MaterialIcon name="palette" size={16} />Color Palette
                            </strong>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                              {(
                                [
                                  ['teal', 'Teal / Cyan'],
                                  ['ocean', 'Deep Ocean'],
                                  ['slate', 'Forest Slate'],
                                ] as [ColorPalette, string][]
                              ).map(([id, label]) => (
                                <button
                                  key={id}
                                  className={`btn ${settings.palette === id ? 'btn-primary' : ''}`}
                                  onClick={() => setSettings((s) => ({ ...s, palette: id }))}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </>
                      )}

                      {settingsAll && <h3 style={{ margin: '14px 0 0', paddingTop: 14, borderTop: '1px solid var(--md-sys-color-outline-variant)' }}>Quiz Defaults</h3>}
                      {(settingsSection === 'quiz' || settingsAll) && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <MaterialIcon name="timer" size={20} />
                          <div style={{ flex: 1 }}>
                            <strong>Timed mode</strong>
                            <div style={{ fontSize: '0.82rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                              1 minute per question, auto-pause when idle
                            </div>
                          </div>
                          <button
                            className={`btn ${timedMode ? 'btn-tonal' : ''}`}
                            onClick={() => setTimedMode((t) => !t)}
                          >
                            {timedMode ? 'Timed (1m/Q)' : 'Untimed'}
                          </button>
                        </div>
                      )}

                      {settingsAll && <h3 style={{ margin: '14px 0 0', paddingTop: 14, borderTop: '1px solid var(--md-sys-color-outline-variant)' }}>Profile</h3>}
                      {(settingsSection === 'profile' || settingsAll) && (
                        <div>
                          <strong style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                            <MaterialIcon name="edit" size={16} />Profile
                          </strong>
                          <input
                            type="text"
                            placeholder="Display name (optional — never required)"
                            value={profile.displayName ?? ''}
                            onChange={(e) => {
                              if (!profile) return;
                              const next = { ...profile, displayName: e.target.value || undefined };
                              setProfile(next);
                              saveProfile(next);
                              syncProfile(settings, next);
                            }}
                            style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--md-sys-color-outline)', background: 'var(--md-sys-color-background)', color: 'var(--md-sys-color-on-surface)' }}
                          />
                          <div style={{ fontSize: '0.78rem', marginTop: 6, color: 'var(--md-sys-color-on-surface-variant)' }}>
                            Anonymous device ID: <code>{deviceUid()}</code> — this is how your progress follows you across devices. No login required.
                          </div>
                        </div>
                      )}

                      {settingsAll && <h3 style={{ margin: '14px 0 0', paddingTop: 14, borderTop: '1px solid var(--md-sys-color-outline-variant)' }}>AI Features</h3>}
                      {(settingsSection === 'ai' || settingsAll) && (
                        <div>
                          <strong style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                            <MaterialIcon name="auto_awesome" size={16} />AI Study Plan &amp; Hint Key (Saved Locally Only)
                          </strong>
                          <div style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                            <M3Select
                              value={settings.aiProvider}
                              onChange={(v) => {
                                const prov = v as 'gemini' | 'openai';
                                setSettings((s) => ({
                                  ...s,
                                  aiProvider: prov,
                                  aiModel: prov === 'gemini' ? DEFAULT_GEMINI_MODEL : DEFAULT_OPENAI_MODEL,
                                }));
                              }}
                              options={[
                                { value: 'gemini', label: 'Gemini' },
                                { value: 'openai', label: 'OpenAI' },
                              ]}
                            />
                            <M3Select
                              value={settings.aiModel}
                              onChange={(v) => setSettings((s) => ({ ...s, aiModel: v }))}
                              options={(
                                (settings.aiProvider === 'gemini' ? GEMINI_MODELS : OPENAI_MODELS).map((m) => ({
                                  value: m.id,
                                  label: m.label,
                                }))
                              ).concat(
                                GEMINI_MODELS.concat(OPENAI_MODELS).some((m) => m.id === settings.aiModel)
                                  ? []
                                  : [{ value: settings.aiModel, label: settings.aiModel }]
                              )}
                            />
                            <input
                              type="password"
                              placeholder="Paste API key (localStorage only)"
                              value={settings.aiApiKey}
                              onChange={(e) =>
                                setSettings((s) => ({ ...s, aiApiKey: e.target.value }))
                              }
                              style={{ flex: 1, minWidth: 180, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--md-sys-color-outline)', background: 'var(--md-sys-color-background)', color: 'var(--md-sys-color-on-surface)' }}
                            />
                            <button
                              className="btn btn-tonal"
                              disabled={aiTesting}
                              onClick={async () => {
                                setAiTesting(true);
                                setAiTestStatus('Testing…');
                                const err = await testAiConnection(
                                  settings.aiProvider,
                                  settings.aiModel,
                                  settings.aiApiKey
                                );
                                setAiTestStatus(err ?? `Connected · ${settings.aiModel} OK`);
                                setAiTesting(false);
                              }}
                            >
                              {aiTesting ? 'Testing…' : 'Test Connection'}
                            </button>
                          </div>
                          {aiTestStatus && (
                            <div style={{ fontSize: '0.82rem', marginTop: 6, color: aiTestStatus.startsWith('Connected') ? 'var(--md-sys-color-success)' : 'var(--md-sys-color-error)' }}>
                              {aiTestStatus}
                            </div>
                          )}
                          <p style={{ margin: '8px 0 0', fontSize: '0.8rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                            Free-tier quota is per model — if one model is rate-limited, switch models above.
                          </p>
                        </div>
                      )}

                      {settingsAll && <h3 style={{ margin: '14px 0 0', paddingTop: 14, borderTop: '1px solid var(--md-sys-color-outline-variant)' }}>Reminders</h3>}
                      {(settingsSection === 'reminders' || settingsAll) && (
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <MaterialIcon name="notifications" size={22} />
                            <div style={{ flex: 1 }}>
                              <strong>Daily study reminder</strong>
                              <div style={{ fontSize: '0.82rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                                A motivational nudge while the app is open — paused tests, streaks, and study plans
                              </div>
                            </div>
                            <button
                              className={`btn ${settings.remindersEnabled ? 'btn-tonal' : ''}`}
                              onClick={async () => {
                                if (settings.remindersEnabled) {
                                  setSettings((s) => ({ ...s, remindersEnabled: false }));
                                  return;
                                }
                                if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
                                  const perm = await Notification.requestPermission();
                                  if (perm !== 'granted') {
                                    window.alert('Notifications are blocked. Allow them in your browser site settings to enable reminders.');
                                    return;
                                  }
                                }
                                setSettings((s) => ({ ...s, remindersEnabled: true }));
                              }}
                            >
                              {settings.remindersEnabled ? 'On' : 'Off'}
                            </button>
                          </div>
                          <p style={{ margin: '10px 0 0', fontSize: '0.8rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                            Browsers only allow notifications from an installed app or open tab — the reminder fires while GATVer is open, and the Android app delivers a real system notification daily at 7 PM.
                          </p>
                        </div>
                      )}

                      {settingsAll && <h3 style={{ margin: '14px 0 0', paddingTop: 14, borderTop: '1px solid var(--md-sys-color-outline-variant)' }}>Backup & Sync</h3>}
                      {(settingsSection === 'backup' || settingsAll) && (
                        <div>
                          <strong style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                            <MaterialIcon name="download" size={16} />Backup &amp; Sync
                          </strong>
                          <p style={{ margin: '0 0 8px', color: 'var(--md-sys-color-on-surface-variant)', fontSize: '0.88rem' }}>
                            Your progress is saved on this device while offline. After you create a private Gist with Sync Gist, changes upload automatically when your connection returns.
                          </p>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                            <button className="btn" onClick={handleExportJson}>Export JSON</button>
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
                          <div style={{ display: 'flex', gap: 8 }}>
                            <input
                              type="password"
                              placeholder="GitHub Token (gist scope)"
                              value={settings.githubToken}
                              onChange={(e) =>
                                setSettings((s) => ({ ...s, githubToken: e.target.value }))
                              }
                              style={{ flex: 1, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--md-sys-color-outline)', background: 'var(--md-sys-color-background)', color: 'var(--md-sys-color-on-surface)' }}
                            />
                            <button className="btn btn-tonal" onClick={handleSyncToGist}>
                              Sync Gist
                            </button>
                          </div>
                          {gistStatus && (
                            <div style={{ fontSize: '0.82rem', marginTop: 6, color: 'var(--md-sys-color-on-surface-variant)' }}>
                              {gistStatus}
                            </div>
                          )}
                        </div>
                      )}

                      {settingsAll && <h3 style={{ margin: '14px 0 0', paddingTop: 14, borderTop: '1px solid var(--md-sys-color-outline-variant)' }}>Reader Access</h3>}
                      {(settingsSection === 'reader' || settingsAll) && (
                        <div>
                          <strong style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                            <MaterialIcon name="lock" size={16} />Interactive Reader
                          </strong>
                          {settings.readerUnlocked ? (
                            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                              Unlocked — the Reader tab is available in the navigation.
                            </p>
                          ) : (
                            <>
                              <p style={{ margin: '0 0 8px', color: 'var(--md-sys-color-on-surface-variant)', fontSize: '0.88rem' }}>
                                Enter the access code to unlock the interactive question reader.
                              </p>
                              <div style={{ display: 'flex', gap: 8 }}>
                                <input
                                  type="password"
                                  placeholder="Access code"
                                  value={readerCode}
                                  onChange={(e) => setReaderCode(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      const ok = readerCode.trim().toLowerCase() === 'gatver is the king of verbal';
                                      setReaderMsg(ok ? '' : 'Incorrect code.');
                                      if (ok) {
                                        setSettings((s) => ({ ...s, readerUnlocked: true }));
                                        setReaderCode('');
                                      }
                                    }
                                  }}
                                  style={{ flex: 1, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--md-sys-color-outline)', background: 'var(--md-sys-color-background)', color: 'var(--md-sys-color-on-surface)' }}
                                />
                                <button
                                  className="btn btn-tonal"
                                  onClick={() => {
                                    const ok = readerCode.trim().toLowerCase() === 'gatver is the king of verbal';
                                    setReaderMsg(ok ? '' : 'Incorrect code.');
                                    if (ok) {
                                      setSettings((s) => ({ ...s, readerUnlocked: true }));
                                      setReaderCode('');
                                    }
                                  }}
                                >
                                  Unlock
                                </button>
                              </div>
                              {readerMsg && (
                                <div style={{ fontSize: '0.82rem', marginTop: 6, color: 'var(--md-sys-color-error)' }}>{readerMsg}</div>
                              )}
                            </>
                          )}
                        </div>
                      )}

                      {settingsAll && <h3 style={{ margin: '14px 0 0', paddingTop: 14, borderTop: '1px solid var(--md-sys-color-outline-variant)' }}>About</h3>}
                      {(settingsSection === 'about' || settingsAll) && (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '12px 0', width: '100%' }}>
                          <span className="display-font" style={{ fontWeight: 800, fontSize: '2rem' }}>
                            <span style={{ color: '#22d3ee' }}>GAT</span>
                            <span style={{ color: '#5eead4' }}>ver</span>
                          </span>
                          <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>v2.0.1 · GAT Verbal Studio</span>
                          <a
                            href="https://github.com/Anonyoumss/GATVer"
                            target="_blank"
                            rel="noreferrer"
                            style={{ fontSize: '0.85rem', fontWeight: 700, textDecoration: 'none' }}
                          >
                            <span style={{ color: '#22d3ee' }}>GAT</span>
                            <span style={{ color: '#5eead4' }}>ver</span>
                            <span style={{ color: 'var(--md-sys-color-on-surface-variant)' }}> · github.com/Anonyoumss/GATVer</span>
                          </a>
                          <p style={{ margin: '8px 0 0', fontSize: '0.82rem', color: 'var(--md-sys-color-on-surface-variant)', textAlign: 'center' }}>
                            Install: use your browser's install icon in the address bar (or menu → Install app). On Android, install the APK from GitHub Releases.
                          </p>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, width: '100%', marginTop: 12 }}>
                            <div className="card" style={{ textAlign: 'center', padding: 14 }}>
                              <div style={{ fontSize: '1.4rem', fontWeight: 800 }}>{gatBank.modules.length} modules</div>
                              <div style={{ fontSize: '0.78rem', color: 'var(--md-sys-color-on-surface-variant)' }}>{gatBank.modules.reduce((s, m) => s + m.questions.length, 0)} questions</div>
                            </div>
                            <div className="card" style={{ textAlign: 'center', padding: 14 }}>
                              <div style={{ fontSize: '1.4rem', fontWeight: 800 }}>{attempts.length}</div>
                              <div style={{ fontSize: '0.78rem', color: 'var(--md-sys-color-on-surface-variant)' }}>tests completed</div>
                            </div>
                            <div className="card" style={{ textAlign: 'center', padding: 14 }}>
                              <div style={{ fontSize: '1.4rem', fontWeight: 800 }}>{profile?.streakDays ?? 0}</div>
                              <div style={{ fontSize: '0.78rem', color: 'var(--md-sys-color-on-surface-variant)' }}>day streak</div>
                            </div>
                          </div>
                          <p style={{ margin: '12px 0 0', fontSize: '0.85rem', color: 'var(--md-sys-color-on-surface-variant)', textAlign: 'center' }}>
                            100% offline — all progress stays on this device unless you enable sync.
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      <footer className="footer">
        <div className="footer-inner">
          <span>
            GATVer · GAT Verbal Studio · 14 Modules · 799 Questions ·{' '}
            <a
              href="https://github.com/Anonyoumss/GATVer"
              target="_blank"
              rel="noreferrer"
              style={{ color: 'inherit', fontWeight: 700 }}
            >
              <span style={{ color: '#22d3ee' }}>GAT</span>
              <span style={{ color: '#5eead4' }}>ver</span> on GitHub
            </a>
          </span>
          <div style={{ display: 'flex', gap: 12 }}>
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
      </div>

      {/* Streak detail dialog */}
      {showStreakInfo && (() => {
        const dates = allActiveDates(profile, attempts);
        const longest = Math.max(profile?.longestStreak ?? 0, longestStreak(dates));
        const cur = currentStreak(dates);
        // last 30 days grid
        const cells: { iso: string; active: boolean; future: boolean }[] = [];
        for (let i = 29; i >= 0; i--) {
          const d = new Date();
          d.setDate(d.getDate() - i);
          const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          cells.push({ iso, active: dates.has(iso), future: false });
        }
        return (
          <div
            style={{
              position: 'fixed', inset: 0, zIndex: 60,
              backgroundColor: 'rgba(0,0,0,0.45)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
            }}
            onClick={() => setShowStreakInfo(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              className="card"
              style={{ width: '100%', maxWidth: 420, padding: 20 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <MaterialIcon name="local_fire_department" size={22} filled /> Your Streak
                </h3>
                <button className="btn btn-ghost" onClick={() => setShowStreakInfo(false)} aria-label="Close">
                  <MaterialIcon name="close" size={18} />
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 16 }}>
                {[
                  ['Current', `${cur}d`],
                  ['Longest', `${longest}d`],
                  ['Active days', `${dates.size}`],
                ].map(([label, value]) => (
                  <div key={label} style={{ textAlign: 'center', padding: '10px 6px', borderRadius: 12, backgroundColor: 'var(--md-sys-color-surface-container)' }}>
                    <div style={{ fontSize: '1.3rem', fontWeight: 800 }}>{value}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--md-sys-color-on-surface-variant)' }}>{label}</div>
                  </div>
                ))}
              </div>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--md-sys-color-on-surface-variant)', marginBottom: 8 }}>
                LAST 30 DAYS
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 6 }}>
                {cells.map((c) => (
                  <div
                    key={c.iso}
                    title={c.iso}
                    style={{
                      aspectRatio: '1', borderRadius: 6,
                      backgroundColor: c.active
                        ? 'var(--md-sys-color-primary)'
                        : 'var(--md-sys-color-surface-container-high)',
                    }}
                  />
                ))}
              </div>
              <p style={{ margin: '14px 0 0', fontSize: '0.82rem', color: 'var(--md-sys-color-on-surface-variant)' }}>
                Finish any quiz on a day to keep the chain alive.
              </p>
            </motion.div>
          </div>
        );
      })()}

      {/* Mobile bottom navigation (M3 expressive pill bar) */}
      {!activeSession && (
        <>
          <nav className="bottom-nav">
            {(
              [
                ['home', 'Home', 'home'],
                ['modules', 'Modules', 'menu_book'],
                ['parts', 'Sections', 'list'],
                ['mocks', 'Mocks', 'sports_score'],
                ['plan', 'Plan', 'checklist'],
              ] as [TabId, string, string][]
            ).map(([id, label, icon]) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  className={`bottom-nav-item ${active ? 'active' : ''}`}
                  onClick={() => setTab(id)}
                  aria-current={active ? 'page' : undefined}
                >
                  <span style={{ position: 'relative', display: 'inline-flex' }}>
                    {active && (
                      <motion.span
                        layoutId="bottomnav-pill"
                        className="bottom-nav-pill"
                        transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                      />
                    )}
                    <motion.span whileTap={{ scale: 0.85 }} style={{ display: 'flex', position: 'relative', zIndex: 1 }}>
                      <MaterialIcon name={icon} size={20} filled={active} />
                    </motion.span>
                  </span>
                  <span className="bottom-nav-label">{label}</span>
                </button>
              );
            })}
            <button
              className={`bottom-nav-item ${moreIsActive ? 'active' : ''}`}
              onClick={() => setShowMoreSheet(true)}
              aria-haspopup="dialog"
              aria-expanded={showMoreSheet}
            >
              <span style={{ position: 'relative', display: 'inline-flex' }}>
                {moreIsActive && (
                  <motion.span
                    layoutId="bottomnav-pill"
                    className="bottom-nav-pill"
                    transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  />
                )}
                <motion.span whileTap={{ scale: 0.85 }} style={{ display: 'flex', position: 'relative', zIndex: 1 }}>
                  <MaterialIcon name={moreIsActive ? 'menu_open' : 'menu'} size={20} filled={moreIsActive} />
                </motion.span>
              </span>
              <span className="bottom-nav-label">More</span>
            </button>
          </nav>

          {/* Mobile "More" bottom sheet */}
          {showMoreSheet && (
            <div
              className="bottom-sheet-backdrop"
              onClick={() => setShowMoreSheet(false)}
            >
              <motion.div
                className="bottom-sheet"
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                transition={{ type: 'spring', stiffness: 380, damping: 34 }}
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label="More destinations"
              >
                <div className="bottom-sheet-handle" />
                {navItems.filter((i) => !PRIMARY_TABS.includes(i.id)).map((item) => {
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      className={`bottom-sheet-item ${active ? 'active' : ''}`}
                      onClick={() => {
                        setTab(item.id);
                        setShowMoreSheet(false);
                      }}
                      aria-current={active ? 'page' : undefined}
                    >
                      <MaterialIcon name={item.icon} size={22} filled={active} />
                      <span>
                        {item.label}
                        {item.id === 'mistakes' ? ` (${mistakeList.length})` : ''}
                      </span>
                    </button>
                  );
                })}
                <div className="bottom-sheet-divider" />
                <button
                  className="bottom-sheet-item"
                  onClick={() => setTimedMode(!timedMode)}
                  aria-pressed={timedMode}
                >
                  <MaterialIcon name="timer" size={22} filled={timedMode} />
                  <span>
                    Timed mode
                    <small style={{ display: 'block', fontSize: '0.72rem', opacity: 0.7 }}>
                      {timedMode ? '1 min per question' : 'Untimed practice'}
                    </small>
                  </span>
                  <span
                    style={{
                      marginLeft: 'auto',
                      width: 40,
                      height: 22,
                      borderRadius: 11,
                      background: timedMode
                        ? 'var(--md-sys-color-primary)'
                        : 'var(--md-sys-color-surface-container-highest)',
                      position: 'relative',
                      transition: 'background 200ms ease',
                      flexShrink: 0,
                    }}
                  >
                    <motion.span
                      animate={{ x: timedMode ? 18 : 2 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 32 }}
                      style={{
                        position: 'absolute',
                        top: 2,
                        width: 18,
                        height: 18,
                        borderRadius: '50%',
                        background: timedMode
                          ? 'var(--md-sys-color-on-primary)'
                          : 'var(--md-sys-color-on-surface-variant)',
                      }}
                    />
                  </span>
                </button>
              </motion.div>
            </div>
          )}
        </>
      )}

      {legalModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(13, 21, 22, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            zIndex: 60,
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
                ? 'GATVer is an educational practice tool. All quiz content is provided for personal study and exam preparation.'
                : 'All progress — streak, quiz attempts, mistake logs, study plans, and settings — is stored locally in your browser localStorage as a single exportable file. No data is transmitted to any external server unless you explicitly trigger AI features or GitHub Gist sync.'}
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
