import { gatBank, questionsById } from './quizGenerator';
import type { MistakeRecord, QuestionType, QuizAttempt } from '../types/gat';
import { TYPE_LABELS } from './quizGenerator';

export interface ModuleStat {
  moduleId: string;
  moduleNumber: number;
  title: string;
  attempts: number;
  questionsAnswered: number;
  correct: number;
  bestAccuracy: number | null;
  lastAccuracy: number | null;
  lastAttemptAt: string | null;
  mistakes: number;
  /** Recommended action derived from performance. */
  status: 'unseen' | 'mastered' | 'good' | 'needs-review' | 'retake';
}

export interface TypeStat {
  type: QuestionType;
  label: string;
  questions: number;
  answered: number;
  correct: number;
  accuracy: number | null;
  mistakes: number;
}

export interface TopicStat {
  key: string;
  label: string;
  count: number;
}

const MASTERY_THRESHOLD = 85;
const REVIEW_THRESHOLD = 70;

export function computeModuleStats(
  attempts: QuizAttempt[],
  mistakes: Record<string, MistakeRecord>
): ModuleStat[] {
  const mistakeCountByModule: Record<string, number> = {};
  for (const m of Object.values(mistakes)) {
    const q = questionsById[m.questionId];
    if (q) {
      mistakeCountByModule[q.moduleId] = (mistakeCountByModule[q.moduleId] ?? 0) + 1;
    }
  }

  return gatBank.modules.map((mod) => {
    const modAttempts = attempts.filter(
      (a) => (a.kind === 'module' || a.kind === 'module_type') && a.moduleId === mod.id
    );
    const questionsAnswered = modAttempts.reduce((s, a) => s + a.totalQuestions, 0);
    const correct = modAttempts.reduce((s, a) => s + a.correctCount, 0);
    const accuracies = modAttempts.map((a) => a.accuracy);
    const last = modAttempts[0]; // attempts are stored newest-first

    let status: ModuleStat['status'] = 'unseen';
    if (modAttempts.length > 0) {
      const best = Math.max(...accuracies);
      const lastAcc = last?.accuracy ?? 0;
      if (best >= MASTERY_THRESHOLD && lastAcc >= MASTERY_THRESHOLD) status = 'mastered';
      else if (lastAcc >= REVIEW_THRESHOLD) status = 'good';
      else if (lastAcc >= 40) status = 'needs-review';
      else status = 'retake';
    }

    return {
      moduleId: mod.id,
      moduleNumber: mod.number,
      title: mod.title,
      attempts: modAttempts.length,
      questionsAnswered,
      correct,
      bestAccuracy: accuracies.length ? Math.max(...accuracies) : null,
      lastAccuracy: last?.accuracy ?? null,
      lastAttemptAt: last?.completedAt ?? null,
      mistakes: mistakeCountByModule[mod.id] ?? 0,
      status,
    };
  });
}

export function computeTypeStats(
  attempts: QuizAttempt[],
  mistakes: Record<string, MistakeRecord>
): TypeStat[] {
  return (Object.keys(TYPE_LABELS) as QuestionType[]).map((type) => {
    let answered = 0;
    let correct = 0;
    for (const a of attempts) {
      if (!a.answers) continue;
      for (const [qid, chosen] of Object.entries(a.answers)) {
        const q = questionsById[qid];
        if (!q || q.type !== type) continue;
        answered++;
        if (chosen === q.correctLabel) correct++;
      }
    }
    let mistakeCount = 0;
    for (const m of Object.values(mistakes)) {
      const q = questionsById[m.questionId];
      if (q?.type === type) mistakeCount++;
    }
    return {
      type,
      label: TYPE_LABELS[type],
      questions: gatBank.modules.reduce(
        (s, mod) => s + mod.questions.filter((q) => q.type === type).length,
        0
      ),
      answered,
      correct,
      accuracy: answered > 0 ? Math.round((correct / answered) * 100) : null,
      mistakes: mistakeCount,
    };
  });
}

/** Questions-per-topic breakdown for the "most practiced" bar chart. */
export function computeTopicStats(attempts: QuizAttempt[]): TopicStat[] {
  const counts: Record<string, number> = {};
  for (const a of attempts) {
    for (const qid of Object.keys(a.answers ?? {})) {
      const q = questionsById[qid];
      if (!q) continue;
      const key = `${q.moduleId}::${q.type}`;
      counts[key] = (counts[key] ?? 0) + 1;
    }
  }
  const byModule = new Map(gatBank.modules.map((m) => [m.id, m]));
  return Object.entries(counts)
    .map(([key, count]) => {
      const [moduleId, type] = key.split('::');
      const mod = byModule.get(moduleId);
      return {
        key,
        label: `${mod ? `M${mod.number}` : '?'} · ${TYPE_LABELS[type as QuestionType] ?? type}`,
        count,
      };
    })
    .sort((a, b) => b.count - a.count);
}

/** Accuracy trend across completed attempts (oldest → newest). */
export function computeTrend(attempts: QuizAttempt[]): { label: string; accuracy: number }[] {
  return attempts
    .slice()
    .reverse()
    .map((a) => ({
      label: a.title.length > 18 ? `${a.title.slice(0, 18)}…` : a.title,
      accuracy: a.accuracy,
    }));
}

export interface ReadinessResult {
  /** 0-100 exam readiness estimate. */
  score: number;
  label: string;
  /** Modules dragging the score down, weakest first. */
  weakest: ModuleStat[];
  attemptedModules: number;
  totalModules: number;
}

/**
 * Exam readiness: per-module score = last accuracy minus a mistake-density
 * penalty, averaged over attempted modules and scaled by topic coverage.
 */
export function computeReadiness(moduleStats: ModuleStat[]): ReadinessResult {
  const attempted = moduleStats.filter((m) => m.attempts > 0);
  const total = moduleStats.length || 1;
  if (attempted.length === 0) {
    return { score: 0, label: 'Not started', weakest: [], attemptedModules: 0, totalModules: total };
  }
  const scored = attempted.map((m) => {
    const acc = m.lastAccuracy ?? m.bestAccuracy ?? 0;
    const penalty = Math.min(25, (m.mistakes / Math.max(m.questionsAnswered, 1)) * 100 * 0.5);
    return { stat: m, value: Math.max(0, acc - penalty) };
  });
  const mean = scored.reduce((s, x) => s + x.value, 0) / scored.length;
  const coverage = attempted.length / total;
  // Unseen topics cap the ceiling: full marks needs every module attempted.
  const score = Math.round(mean * (0.35 + 0.65 * coverage));
  const weakest = scored
    .slice()
    .sort((a, b) => a.value - b.value)
    .slice(0, 3)
    .map((x) => x.stat);
  const label = score >= 75 ? 'On track' : score >= 50 ? 'Building' : score >= 25 ? 'Needs work' : 'Behind';
  return { score, label, weakest, attemptedModules: attempted.length, totalModules: total };
}

export function statusLabel(status: ModuleStat['status']): string {
  switch (status) {
    case 'mastered': return 'Mastered';
    case 'good': return 'Good';
    case 'needs-review': return 'Needs Review';
    case 'retake': return 'Retake Advised';
    default: return 'Not Started';
  }
}

export function statusColor(status: ModuleStat['status']): string {
  switch (status) {
    case 'mastered': return 'var(--md-sys-color-success)';
    case 'good': return 'var(--md-sys-color-primary)';
    case 'needs-review': return '#d9930d';
    case 'retake': return 'var(--md-sys-color-error)';
    default: return 'var(--md-sys-color-on-surface-variant)';
  }
}

export interface QuestionStat {
  seen: number;
  correct: number;
}

/** Derive per-question exposure stats from recorded quiz attempts. */
export function computeQuestionStats(
  attempts: QuizAttempt[]
): Map<string, QuestionStat> {
  const stats = new Map<string, QuestionStat>();
  for (const attempt of attempts) {
    for (const [qid, label] of Object.entries(attempt.answers ?? {})) {
      const q = questionsById[qid];
      if (!q) continue;
      const s = stats.get(qid) ?? { seen: 0, correct: 0 };
      s.seen += 1;
      if (label === q.correctLabel) s.correct += 1;
      stats.set(qid, s);
    }
  }
  return stats;
}

/** Analytics bundle for a module cover page. */
export interface ModuleAnalytics {
  attempts: number;
  questionsAnswered: number;
  correct: number;
  accuracy: number | null;
  bestAccuracy: number | null;
  lastAttemptAt: string | null;
  /** Per question-type accuracy within this module. */
  byType: { type: QuestionType; answered: number; correct: number; accuracy: number | null }[];
  /** Questions never answered yet. */
  unseenCount: number;
  flaggedCount: number;
}

export function computeModuleAnalytics(
  moduleId: string,
  attempts: QuizAttempt[],
  qStats: Map<string, QuestionStat>
): ModuleAnalytics {
  const mod = gatBank.modules.find((m) => m.id === moduleId);
  const modAttempts = attempts.filter(
    (a) => (a.kind === 'module' || a.kind === 'module_type') && a.moduleId === moduleId
  );
  const correct = modAttempts.reduce((s, a) => s + a.correctCount, 0);
  const answered = modAttempts.reduce((s, a) => s + a.totalQuestions, 0);
  const accuracies = modAttempts.map((a) => a.accuracy);
  const modQuestionIds = new Set((mod?.questions ?? []).map((q) => q.id));
  const typeMap = new Map<QuestionType, { answered: number; correct: number }>();
  for (const [qid, s] of qStats) {
    if (!modQuestionIds.has(qid)) continue;
    const t = questionsById[qid]?.type;
    if (!t) continue;
    const e = typeMap.get(t) ?? { answered: 0, correct: 0 };
    e.answered += s.seen;
    e.correct += s.correct;
    typeMap.set(t, e);
  }
  return {
    attempts: modAttempts.length,
    questionsAnswered: answered,
    correct,
    accuracy: answered ? Math.round((correct / answered) * 100) : null,
    bestAccuracy: accuracies.length ? Math.max(...accuracies) : null,
    lastAttemptAt: modAttempts[0]?.completedAt ?? null,
    byType: (Object.keys(TYPE_LABELS) as QuestionType[]).map((t) => {
      const e = typeMap.get(t) ?? { answered: 0, correct: 0 };
      return {
        type: t,
        answered: e.answered,
        correct: e.correct,
        accuracy: e.answered ? Math.round((e.correct / e.answered) * 100) : null,
      };
    }),
    unseenCount: (mod?.questions ?? []).filter((q) => !qStats.has(q.id)).length,
    flaggedCount: mod?.flaggedCount ?? 0,
  };
}
