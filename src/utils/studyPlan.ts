import { gatBank } from './quizGenerator';
import type {
  MistakeRecord,
  QuizAttempt,
  StudyPlan,
  StudyTask,
} from '../types/gat';

export function generateStudyPlan(
  examDateISO: string,
  dailyHours: number,
  attempts: QuizAttempt[] = [],
  mistakes: Record<string, MistakeRecord> = {}
): StudyPlan {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exam = new Date(examDateISO + 'T00:00:00');
  const diffMs = exam.getTime() - today.getTime();
  const totalDays = Math.max(3, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));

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
    const d = new Date(today);
    d.setDate(today.getDate() + clampedDay);
    tasks.push({
      ...item,
      dayIndex: clampedDay + 1,
      dateISO: d.toISOString().slice(0, 10),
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
    examDate: examDateISO,
    dailyHours,
    createdAt: new Date().toISOString(),
    generatedBy: 'spaced',
    tasks,
  };
}

export async function generateAiStudyPlan(
  provider: 'gemini' | 'openai',
  apiKey: string,
  examDateISO: string,
  dailyHours: number,
  attempts: QuizAttempt[],
  mistakes: Record<string, MistakeRecord>
): Promise<StudyPlan> {
  const basePlan = generateStudyPlan(examDateISO, dailyHours, attempts, mistakes);
  const summary = {
    examDate: examDateISO,
    dailyHours,
    completedAttempts: attempts.length,
    totalMistakes: Object.keys(mistakes).length,
    repeatMistakes: Object.values(mistakes).filter((m) => m.missCount >= 2).length,
  };

  const prompt = `You are a GAT Verbal study coach. Given this student state: ${JSON.stringify(
    summary
  )}, return a JSON array of up to 12 priority study task objects with fields: dayIndex (number >=1), title (string), kind ("module"|"part24"|"mock48"|"mistakes"), targetId (string, e.g. "mod-1" or "1"), estimatedMinutes (number). Return ONLY valid JSON array, no markdown.`;

  let rawText = '';
  if (provider === 'gemini') {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
        }),
      }
    );
    if (!res.ok) throw new Error(`Gemini API error: ${res.status}`);
    const data = await res.json();
    rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  } else {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI API error: ${res.status}`);
    const data = await res.json();
    rawText = data?.choices?.[0]?.message?.content ?? '';
  }

  const cleaned = rawText.replace(/```json|```/g, '').trim();
  const parsed = JSON.parse(cleaned) as Array<{
    dayIndex: number;
    title: string;
    kind: 'module' | 'part24' | 'mock48' | 'mistakes';
    targetId: string;
    estimatedMinutes: number;
  }>;

  if (!Array.isArray(parsed) || parsed.length === 0) {
    return basePlan;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const aiTasks: StudyTask[] = parsed.map((item, idx) => {
    const d = new Date(today);
    d.setDate(today.getDate() + Math.max(0, (item.dayIndex || 1) - 1));
    return {
      id: `ai-task-${idx}-${Date.now()}`,
      dayIndex: Math.max(1, item.dayIndex || 1),
      dateISO: d.toISOString().slice(0, 10),
      title: item.title,
      kind: item.kind || 'module',
      targetId: item.targetId || 'mod-1',
      estimatedMinutes: item.estimatedMinutes || 35,
      completed: false,
    };
  });

  return {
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
