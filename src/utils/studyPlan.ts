import { gatBank } from './quizGenerator';
import type { QuizAttempt, StudyPlan, StudyTask } from '../types/gat';

export function generateStudyPlan(
  examDateISO: string,
  dailyHours: number
): StudyPlan {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exam = new Date(examDateISO + 'T00:00:00');
  const diffMs = exam.getTime() - today.getTime();
  const totalDays = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));

  const queue: Omit<StudyTask, 'dayIndex' | 'dateISO'>[] = [];

  // 1. All 14 modules x 3 passes = 42 module sessions
  for (let pass = 1; pass <= 3; pass++) {
    for (const mod of gatBank.modules) {
      queue.push({
        id: `plan-mod-${mod.number}-p${pass}`,
        title: `Module ${mod.number}: ${mod.title} (Pass ${pass}/3)`,
        kind: 'module',
        targetId: mod.id,
        passNumber: pass,
        estimatedMinutes: 55,
        completed: false,
      });
    }
  }

  // 2. 14 realistic 24-question parts
  for (let i = 1; i <= 14; i++) {
    queue.push({
      id: `plan-part-${i}`,
      title: `24-Question GAT Part ${i}`,
      kind: 'part24',
      targetId: String(i),
      estimatedMinutes: 25,
      completed: false,
    });
  }

  // 3. 17 full 48-question mock tests
  for (let i = 1; i <= 17; i++) {
    queue.push({
      id: `plan-mock-${i}`,
      title: `48-Question Verbal Mock ${i}`,
      kind: 'mock48',
      targetId: String(i),
      estimatedMinutes: 50,
      completed: false,
    });
  }

  const dailyMinutesCap = Math.max(30, Math.round(dailyHours * 60));
  const tasks: StudyTask[] = [];
  let dayIdx = 0;
  let dayMinutes = 0;

  for (const item of queue) {
    if (dayMinutes + item.estimatedMinutes > dailyMinutesCap && dayIdx < totalDays - 1) {
      dayIdx++;
      dayMinutes = 0;
    }
    const d = new Date(today);
    d.setDate(today.getDate() + dayIdx);
    const dateISO = d.toISOString().slice(0, 10);
    tasks.push({
      ...item,
      dayIndex: dayIdx + 1,
      dateISO,
    });
    dayMinutes += item.estimatedMinutes;
  }

  return {
    examDate: examDateISO,
    dailyHours,
    createdAt: new Date().toISOString(),
    tasks,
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
    return t;
  });

  return updated ? { ...plan, tasks } : plan;
}
