import { gatBank } from './quizGenerator';
import type {
  MistakeRecord,
  QuizAttempt,
  StudyPlan,
  StudyTask,
} from '../types/gat';

function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function generateStudyPlan(
  examDateISO: string,
  dailyHours: number,
  attempts: QuizAttempt[] = [],
  mistakes: Record<string, MistakeRecord> = {},
  startDateISO?: string
): StudyPlan {
  const parseLocal = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  };
  const start = startDateISO ? parseLocal(startDateISO) : new Date();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exam = parseLocal(examDateISO);
  const diffMs = exam.getTime() - start.getTime();
  const totalDays = Math.max(3, Math.ceil(diffMs / (1000 * 60 * 60 * 24)) + 1);

  const completedModuleCounts: Record<string, number> = {};
  for (const att of attempts) {
    if (att.kind === 'module' && att.moduleId) {
      completedModuleCounts[att.moduleId] =
        (completedModuleCounts[att.moduleId] ?? 0) + 1;
    }
  }

  const tasks: StudyTask[] = [];
  const assignDay = (dayIdx: number, item: Omit<StudyTask, 'dayIndex' | 'dateISO'>) => {
    const clampedDay = Math.max(0, Math.min(totalDays - 1, dayIdx));
    const d = new Date(start);
    d.setDate(start.getDate() + clampedDay);
    tasks.push({
      ...item,
      dayIndex: clampedDay + 1,
      dateISO: isoDay(d),
    });
  };

  // Space Pass 1, Pass 2, Pass 3 evenly across the timeline (never same module twice in one day)
  const bandSize = Math.max(1, Math.floor(totalDays / 3));
  for (let pass = 1; pass <= 3; pass++) {
    const bandStart = (pass - 1) * bandSize;
    gatBank.modules.forEach((mod, idx) => {
      const alreadyDone = (completedModuleCounts[mod.id] ?? 0) >= pass;
      const dayOffset = Math.floor((idx / gatBank.modules.length) * bandSize);
      assignDay(bandStart + dayOffset, {
        id: `plan-mod-${mod.number}-p${pass}`,
        title: `Module ${mod.number}: ${mod.title} (Pass ${pass}/3)`,
        kind: 'module',
        targetId: mod.id,
        passNumber: pass,
        estimatedMinutes: 45,
        completed: alreadyDone,
      });
    });
  }

  // Interleave 14 Official 24-Question Parts
  for (let i = 1; i <= 14; i++) {
    const dayIdx = Math.floor(((i - 1) / 14) * totalDays);
    assignDay(dayIdx, {
      id: `plan-part-${i}`,
      title: `Official GAT Section ${i} (24 Questions)`,
      kind: 'part24',
      targetId: String(i),
      estimatedMinutes: 25,
      completed: false,
    });
  }

  // Interleave 17 Full 48-Question Mock Tests
  for (let i = 1; i <= 17; i++) {
    const dayIdx = Math.floor(((i - 1) / 17) * totalDays);
    assignDay(dayIdx, {
      id: `plan-mock-${i}`,
      title: `Full Verbal Mock Test ${i} (48 Questions)`,
      kind: 'mock48',
      targetId: String(i),
      estimatedMinutes: 50,
      completed: false,
    });
  }

  // Adaptive Mistake Review tasks if user has logged mistakes
  const mistakeCount = Object.keys(mistakes).length;
  if (mistakeCount > 0) {
    const reviewSlots = Math.min(5, Math.max(1, Math.ceil(mistakeCount / 15)));
    for (let r = 1; r <= reviewSlots; r++) {
      const dayIdx = Math.floor((r / (reviewSlots + 1)) * totalDays);
      assignDay(dayIdx, {
        id: `plan-mistakes-${r}`,
        title: `Adaptive Mistake Review (${mistakeCount} missed Qs)`,
        kind: 'mistakes',
        targetId: 'all',
        estimatedMinutes: 20,
        completed: false,
      });
    }
  }

  tasks.sort((a, b) => a.dayIndex - b.dayIndex);

  return {
    startDate: isoDay(start),
    examDate: examDateISO,
    dailyHours,
    createdAt: new Date().toISOString(),
    generatedBy: 'spaced',
    tasks,
  };
}

import { callAi } from './ai';

/**
 * Robustly extracts a JSON array from an LLM response. Models sometimes wrap
 * output in prose/markdown or truncate it mid-string — try progressively
 * friendlier parses before giving up.
 */
function extractJsonArray(raw: string): unknown[] | null {
  let text = raw.replace(/```(?:json)?/gi, '').trim();

  // Fast path: the whole thing is valid JSON.
  try {
    const direct = JSON.parse(text);
    if (Array.isArray(direct)) return direct;
  } catch {
    /* fall through */
  }

  // Slice from the first '[' to the last ']' — handles leading/trailing prose
  // and truncated trailing objects.
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start !== -1 && end > start) {
    const slice = text.slice(start, end + 1);
    try {
      const arr = JSON.parse(slice);
      if (Array.isArray(arr)) return arr;
    } catch {
      /* try repairing truncation below */
    }
    // Repair a truncated tail: cut at the last complete object boundary.
    const lastBrace = slice.lastIndexOf('}');
    if (lastBrace > start) {
      try {
        const arr = JSON.parse(`${slice.slice(0, lastBrace + 1)}]`);
        if (Array.isArray(arr)) return arr;
      } catch {
        /* give up */
      }
    }
  }
  return null;
}

export async function generateAiStudyPlan(
  provider: 'gemini' | 'openai',
  model: string,
  apiKey: string,
  examDateISO: string,
  dailyHours: number,
  attempts: QuizAttempt[],
  mistakes: Record<string, MistakeRecord>,
  startDateISO?: string
): Promise<StudyPlan> {
  const startISO = startDateISO || isoDay(new Date());
  const basePlan = generateStudyPlan(examDateISO, dailyHours, attempts, mistakes, startISO);
  const totalDays = basePlan.tasks.reduce((m, t) => Math.max(m, t.dayIndex), 0);
  const todayISO = isoDay(new Date());
  const summary = {
    today: todayISO,
    planStartDate: startISO,
    examDate: examDateISO,
    totalPlanDays: totalDays,
    dailyHours,
    completedAttempts: attempts.length,
    totalMistakes: Object.keys(mistakes).length,
    repeatMistakes: Object.values(mistakes).filter((m) => m.missCount >= 2).length,
  };

  const prompt = `You are a GAT Verbal study coach. Today is ${todayISO}. The student's study plan starts on ${startISO} and their exam is on ${examDateISO} — that is ${totalDays} study days in total.

Student state: ${JSON.stringify(summary)}

Return a JSON array of study task objects covering the WHOLE plan period — schedule tasks on every study day from day 1 through day ${totalDays}, prioritizing weak areas early. Fields: dayIndex (integer, 1 = ${startISO}, ${totalDays} = ${examDateISO}), title (string), kind ("module"|"part24"|"mock48"|"mistakes"), targetId (string, e.g. "mod-1" or "1"), estimatedMinutes (number). Aim for roughly ${Math.min(totalDays, 60)} tasks total — do NOT stop after a few days. Return ONLY a valid JSON array, no markdown, no commentary.`;

  const rawText = await callAi(provider, model, apiKey, prompt);

  const parsed = extractJsonArray(rawText) as Array<{
    dayIndex: number;
    title: string;
    kind: 'module' | 'part24' | 'mock48' | 'mistakes';
    targetId: string;
    estimatedMinutes: number;
  }> | null;

  if (!parsed || parsed.length === 0) {
    return basePlan;
  }

  const parseLocal = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  };
  const start = parseLocal(startISO);
  const aiTasks: StudyTask[] = parsed.map((item, idx) => {
    const dayIdx = Math.max(1, Math.min(totalDays, Math.round(item.dayIndex || 1)));
    const d = new Date(start);
    d.setDate(start.getDate() + dayIdx - 1);
    return {
      id: `ai-task-${idx}-${Date.now()}`,
      dayIndex: dayIdx,
      dateISO: isoDay(d),
      title: item.title,
      kind: item.kind || 'module',
      targetId: item.targetId || 'mod-1',
      estimatedMinutes: item.estimatedMinutes || 35,
      completed: false,
    };
  });

  return {
    startDate: startISO,
    examDate: examDateISO,
    dailyHours,
    createdAt: new Date().toISOString(),
    generatedBy: 'ai',
    tasks: aiTasks,
  };
}

export function autoCheckPlanTasks(
  plan: StudyPlan | null,
  attempt: QuizAttempt
): StudyPlan | null {
  if (!plan) return null;
  let updated = false;
  const tasks = plan.tasks.map((t) => {
    if (t.completed || updated) return t;
    if (
      attempt.kind === 'module' &&
      t.kind === 'module' &&
      t.targetId === attempt.moduleId
    ) {
      updated = true;
      return { ...t, completed: true };
    }
    if (
      attempt.kind === 'part24' &&
      t.kind === 'part24' &&
      t.targetId === String(attempt.partIndex)
    ) {
      updated = true;
      return { ...t, completed: true };
    }
    if (
      attempt.kind === 'mock48' &&
      t.kind === 'mock48' &&
      t.targetId === String(attempt.mockIndex)
    ) {
      updated = true;
      return { ...t, completed: true };
    }
    if (attempt.kind === 'mistakes' && t.kind === 'mistakes') {
      updated = true;
      return { ...t, completed: true };
    }
    return t;
  });

  return updated ? { ...plan, tasks } : plan;
}
