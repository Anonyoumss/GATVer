import type {
  AppSettings,
  MistakeRecord,
  PausedQuizState,
  QuizAttempt,
  StudyPlan,
  UserProfile,
} from '../types/gat';

const KEYS = {
  profile: 'gatver_profile_v1',
  attempts: 'gatver_attempts_v1',
  mistakes: 'gatver_mistakes_v1',
  plan: 'gatver_plan_v1',
  paused: 'gatver_paused_quiz_v1',
  settings: 'gatver_settings_v1',
};

export interface ExportBundle {
  version: 1;
  exportedAt: string;
  profile: UserProfile | null;
  attempts: QuizAttempt[];
  mistakes: Record<string, MistakeRecord>;
  plan: StudyPlan | null;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  palette: 'teal',
  aiProvider: 'gemini',
  aiModel: 'gemini-2.5-flash',
  aiApiKey: '',
  githubToken: '',
  githubGistId: '',
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(KEYS.settings);
    return raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  localStorage.setItem(KEYS.settings, JSON.stringify(settings));
}

export function loadPausedQuiz(): PausedQuizState | null {
  try {
    const raw = localStorage.getItem(KEYS.paused);
    return raw ? (JSON.parse(raw) as PausedQuizState) : null;
  } catch {
    return null;
  }
}

export function savePausedQuiz(state: PausedQuizState | null): void {
  if (!state) {
    localStorage.removeItem(KEYS.paused);
  } else {
    localStorage.setItem(KEYS.paused, JSON.stringify(state));
  }
}

export function loadProfile(): UserProfile | null {
  try {
    const raw = localStorage.getItem(KEYS.profile);
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}

export function saveProfile(profile: UserProfile): void {
  localStorage.setItem(KEYS.profile, JSON.stringify(profile));
}

export function loadAttempts(): QuizAttempt[] {
  try {
    const raw = localStorage.getItem(KEYS.attempts);
    return raw ? (JSON.parse(raw) as QuizAttempt[]) : [];
  } catch {
    return [];
  }
}

export function saveAttempts(attempts: QuizAttempt[]): void {
  localStorage.setItem(KEYS.attempts, JSON.stringify(attempts));
}

export function loadMistakes(): Record<string, MistakeRecord> {
  try {
    const raw = localStorage.getItem(KEYS.mistakes);
    return raw ? (JSON.parse(raw) as Record<string, MistakeRecord>) : {};
  } catch {
    return {};
  }
}

export function saveMistakes(mistakes: Record<string, MistakeRecord>): void {
  localStorage.setItem(KEYS.mistakes, JSON.stringify(mistakes));
}

export function loadPlan(): StudyPlan | null {
  try {
    const raw = localStorage.getItem(KEYS.plan);
    return raw ? (JSON.parse(raw) as StudyPlan) : null;
  } catch {
    return null;
  }
}

export function savePlan(plan: StudyPlan): void {
  localStorage.setItem(KEYS.plan, JSON.stringify(plan));
}

export function exportAllData(): ExportBundle {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: loadProfile(),
    attempts: loadAttempts(),
    mistakes: loadMistakes(),
    plan: loadPlan(),
  };
}

export function importAllData(bundle: ExportBundle): void {
  if (bundle.profile) saveProfile(bundle.profile);
  if (Array.isArray(bundle.attempts)) saveAttempts(bundle.attempts);
  if (bundle.mistakes) saveMistakes(bundle.mistakes);
  if (bundle.plan) savePlan(bundle.plan);
}
