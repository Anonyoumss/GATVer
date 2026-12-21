import bankRaw from '../data/gatBank.json';
import type {
  GatBank,
  GatModule,
  Passage,
  Question,
  QuestionType,
  QuizAttempt,
  QuizSession,
} from '../types/gat';

export const gatBank = bankRaw as GatBank;

export const allPassagesById: Record<string, Passage> = {};
export const allQuestions: Question[] = [];
export const questionsById: Record<string, Question> = {};

for (const mod of gatBank.modules) {
  for (const p of mod.passages) {
    allPassagesById[p.id] = p;
  }
  for (const q of mod.questions) {
    allQuestions.push(q);
    questionsById[q.id] = q;
  }
}

export const TYPE_LABELS: Record<QuestionType, string> = {
  analogy: 'Verbal Analogies',
  sentence_completion: 'Sentence Completion',
  contextual_error: 'Contextual Error',
  reading: 'Reading Comprehension',
};

export function getModuleById(moduleId: string): GatModule | undefined {
  return gatBank.modules.find((m) => m.id === moduleId);
}

export function buildModuleQuiz(
  moduleId: string,
  timed: boolean,
  typeFilter?: QuestionType
): QuizSession {
  const mod = getModuleById(moduleId);
  if (!mod) {
    throw new Error(`Module not found: ${moduleId}`);
  }
  const questions = typeFilter
    ? mod.questions.filter((q) => q.type === typeFilter)
    : mod.questions;

  const passagesById: Record<string, Passage> = {};
  for (const p of mod.passages) {
    passagesById[p.id] = p;
  }

  return {
    id: `mod-${mod.number}-${typeFilter ?? 'all'}-${Date.now()}`,
    title: typeFilter
      ? `Module ${mod.number}: ${TYPE_LABELS[typeFilter]}`
      : `Module ${mod.number}: ${mod.title}`,
    subtitle: `${questions.length} questions · ${timed ? 'Timed (1 min/Q)' : 'Untimed'}`,
    kind: typeFilter ? 'module_type' : 'module',
    moduleId: mod.id,
    typeFilter,
    timed,
    secondsPerQuestion: 60,
    questions,
    passagesById,
  };
}

/**
 * Pick `targetCount` reading comprehension questions grouped by passage
 * so the test-taker never has to read an entire passage for 1 isolated question.
 */
function pickGroupedReadingQuestions(
  poolByPassage: Map<string, Question[]>,
  passageIds: string[],
  startIdx: number,
  targetCount: number
): Question[] {
  const picked: Question[] = [];
  let cursor = startIdx % passageIds.length;
  let visited = 0;

  while (picked.length < targetCount && visited < passageIds.length) {
    const pid = passageIds[cursor];
    const pQuestions = poolByPassage.get(pid) ?? [];
    if (pQuestions.length > 0) {
      const remaining = targetCount - picked.length;
      if (pQuestions.length <= remaining + 1) {
        picked.push(...pQuestions);
      } else if (picked.length === 0) {
        picked.push(...pQuestions.slice(0, remaining));
      }
    }
    cursor = (cursor + 1) % passageIds.length;
    visited++;
  }

  return picked.slice(0, targetCount);
}

/**
 * Official ETEC GAT Verbal 24-question section:
 * ~8 Analogies, 3 Sentence Completions, 4 Contextual Errors, 9 Reading Comprehension (grouped by passage).
 */
export function buildPart24(partIndex: number, timed: boolean): QuizSession {
  const analogies = allQuestions.filter((q) => q.type === 'analogy');
  const completions = allQuestions.filter((q) => q.type === 'sentence_completion');
  const errors = allQuestions.filter((q) => q.type === 'contextual_error');
  const readings = allQuestions.filter((q) => q.type === 'reading');

  const poolByPassage = new Map<string, Question[]>();
  const passageIds: string[] = [];
  for (const q of readings) {
    const pid = q.passageId ?? 'none';
    if (!poolByPassage.has(pid)) {
      poolByPassage.set(pid, []);
      passageIds.push(pid);
    }
    poolByPassage.get(pid)!.push(q);
  }

  const takeSlice = (arr: Question[], count: number, offset: number): Question[] => {
    const out: Question[] = [];
    for (let i = 0; i < count; i++) {
      out.push(arr[(offset + i) % arr.length]);
    }
    return out;
  };

  const pickedAnalogies = takeSlice(analogies, 8, partIndex * 8);
  const pickedCompletions = takeSlice(completions, 3, partIndex * 3);
  const pickedErrors = takeSlice(errors, 4, partIndex * 4);
  const pickedReadings = pickGroupedReadingQuestions(
    poolByPassage,
    passageIds,
    partIndex * 2,
    9
  );

  const questions = [
    ...pickedAnalogies,
    ...pickedCompletions,
    ...pickedErrors,
    ...pickedReadings,
  ];

  return {
    id: `part24-${partIndex + 1}-${Date.now()}`,
    title: `GAT Verbal Part ${partIndex + 1}`,
    subtitle: `24 questions · Official ETEC distribution · ${timed ? '24 min' : 'Untimed'}`,
    kind: 'part24',
    partIndex: partIndex + 1,
    timed,
    secondsPerQuestion: 60,
    questions,
    passagesById: allPassagesById,
  };
}

/**
 * 48-Question Full Verbal Mock Test:
 * ~16 Analogies, 6 Sentence Completions, 8 Contextual Errors, 18 Reading Comprehension (grouped by passage).
 */
export function buildMock48(mockIndex: number, timed: boolean): QuizSession {
  const analogies = allQuestions.filter((q) => q.type === 'analogy');
  const completions = allQuestions.filter((q) => q.type === 'sentence_completion');
  const errors = allQuestions.filter((q) => q.type === 'contextual_error');
  const readings = allQuestions.filter((q) => q.type === 'reading');

  const poolByPassage = new Map<string, Question[]>();
  const passageIds: string[] = [];
  for (const q of readings) {
    const pid = q.passageId ?? 'none';
    if (!poolByPassage.has(pid)) {
      poolByPassage.set(pid, []);
      passageIds.push(pid);
    }
    poolByPassage.get(pid)!.push(q);
  }

  const takeSlice = (arr: Question[], count: number, offset: number): Question[] => {
    const out: Question[] = [];
    for (let i = 0; i < count; i++) {
      out.push(arr[(offset + i) % arr.length]);
    }
    return out;
  };

  const pickedAnalogies = takeSlice(analogies, 16, mockIndex * 16);
  const pickedCompletions = takeSlice(completions, 6, mockIndex * 6);
  const pickedErrors = takeSlice(errors, 8, mockIndex * 8);
  const pickedReadings = pickGroupedReadingQuestions(
    poolByPassage,
    passageIds,
    mockIndex * 4,
    18
  );

  const questions = [
    ...pickedAnalogies,
    ...pickedCompletions,
    ...pickedErrors,
    ...pickedReadings,
  ];

  return {
    id: `mock48-${mockIndex + 1}-${Date.now()}`,
    title: `Full Verbal Mock Test ${mockIndex + 1}`,
    subtitle: `48 questions · ${timed ? '48 min' : 'Untimed'}`,
    kind: 'mock48',
    mockIndex: mockIndex + 1,
    timed,
    secondsPerQuestion: 60,
    questions,
    passagesById: allPassagesById,
  };
}

/** Rebuild an equivalent quiz session from a stored attempt (for "Retake"). */
export function buildRetakeSession(attempt: QuizAttempt, timed: boolean): QuizSession {
  switch (attempt.kind) {
    case 'module':
      return buildModuleQuiz(attempt.moduleId ?? '', timed);
    case 'module_type':
      return buildModuleQuiz(attempt.moduleId ?? '', timed, attempt.typeFilter);
    case 'part24':
      return buildPart24(Math.max(0, (attempt.partIndex ?? 1) - 1), timed);
    case 'mock48':
      return buildMock48(Math.max(0, (attempt.mockIndex ?? 1) - 1), timed);
    case 'mistakes':
    case 'review':
      return buildMistakeQuiz(Object.keys(attempt.answers ?? {}), timed, false);
  }
}

export function buildMistakeQuiz(
  questionIds: string[],
  timed: boolean,
  repeatOnly: boolean
): QuizSession {
  const questions = questionIds
    .map((id) => questionsById[id])
    .filter((q): q is Question => Boolean(q));

  return {
    id: `mistakes-${repeatOnly ? 'repeat' : 'all'}-${Date.now()}`,
    title: repeatOnly ? 'Repeat Mistakes Review' : 'Mistake Notebook Quiz',
    subtitle: `${questions.length} questions · ${timed ? 'Timed (1 min/Q)' : 'Untimed'}`,
    kind: 'mistakes',
    timed,
    secondsPerQuestion: 60,
    questions,
    passagesById: allPassagesById,
  };
}

/**
 * Test Night Review: a focused 24-question session weighted toward the
 * questions you miss most, get wrong most often, and have practiced least.
 */
export function buildReviewQuiz(
  attempts: QuizAttempt[],
  mistakes: Record<string, import('../types/gat').MistakeRecord>,
  timed: boolean
): QuizSession {
  const stats = new Map<string, { seen: number; correct: number }>();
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

  const scored = allQuestions.map((q) => {
    const s = stats.get(q.id) ?? { seen: 0, correct: 0 };
    const miss = mistakes[q.id]?.missCount ?? 0;
    const accuracy = s.seen ? s.correct / s.seen : 0;
    // Higher = more worth reviewing.
    const score =
      miss * 3 +
      (s.seen ? (1 - accuracy) * 2 : 0) +
      Math.max(0, 3 - s.seen) * 0.8 +
      (q.flagged ? 0.5 : 0);
    return { q, score, seen: s.seen, correct: s.correct, miss };
  });

  scored.sort((a, b) => b.score - a.score || a.q.number - b.q.number);
  const picked = scored.slice(0, 24).map((x) => x.q);

  return {
    id: `review-${Date.now()}`,
    title: 'Test Night Review',
    subtitle: `${picked.length} questions · weakest + least practiced · ${timed ? 'Timed (1 min/Q)' : 'Untimed'}`,
    kind: 'review',
    timed,
    secondsPerQuestion: 60,
    questions: picked,
    passagesById: allPassagesById,
  };
}
