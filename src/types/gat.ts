export type QuestionType =
  | 'analogy'
  | 'sentence_completion'
  | 'contextual_error'
  | 'reading';

export interface Choice {
  label: string;
  text: string;
}

export interface Question {
  id: string;
  number: number;
  moduleId: string;
  moduleNumber: number;
  moduleTitle: string;
  type: QuestionType;
  passageId: string | null;
  promptText: string;
  promptHtml: string;
  choices: Choice[];
  correctLabel: string;
  answerSource: 'review-box' | 'inferred_fallback' | 'manual_review' | null;
  note?: string;
  confidence?: string;
  /** True when the source material itself was uncertain about this item. */
  flagged?: boolean;
  /** 1 = odd, 2 = very out of place. */
  flagLevel?: number;
  /** Analogy items: the relationship being tested. */
  relationship?: string;
  /** Option texts that were AI-generated distractors in the source. */
  generatedOptions?: string[];
}

export interface Passage {
  id: string;
  title: string;
  bodyHtml: string;
  /** Words underlined in the source passage (reference targets). */
  underlinedWords?: string[];
  generated?: boolean;
  partlyGenerated?: boolean;
}

export interface Takeaway {
  title: string;
  text: string;
}

export interface GatModule {
  id: string;
  number: number;
  title: string;
  /** Short evocative name shown before the official title, e.g. "The Climb". */
  nickname?: string;
  /** Mnemonic story that encodes this module's answers. */
  memoryStory?: string;
  /** Verbal-section score reported for this module's source test. */
  score?: string;
  flaggedCount?: number;
  passages: Passage[];
  questions: Question[];
  takeaways: Takeaway[];
}

/** Per-question exposure stats: how often seen and how often answered right. */
export interface QuestionStats {
  seen: number;
  correct: number;
}

export interface GatBank {
  modules: GatModule[];
}

export type QuizModeKind =
  | 'module'
  | 'module_type'
  | 'part24'
  | 'mock48'
  | 'mistakes'
  | 'review';

export interface QuizSession {
  id: string;
  title: string;
  subtitle: string;
  kind: QuizModeKind;
  moduleId?: string;
  typeFilter?: QuestionType;
  partIndex?: number;
  mockIndex?: number;
  timed: boolean;
  secondsPerQuestion: number;
  questions: Question[];
  passagesById: Record<string, Passage>;
}

export interface PausedQuizState {
  session: QuizSession;
  currentIdx: number;
  answers: Record<string, string>;
  flagged: Record<string, boolean>;
  elapsedSeconds: number;
  pausedAt: string;
}

export interface QuizAttempt {
  id: string;
  sessionId: string;
  title: string;
  kind: QuizModeKind;
  moduleId?: string;
  typeFilter?: QuestionType;
  partIndex?: number;
  mockIndex?: number;
  timed: boolean;
  startedAt: string;
  completedAt: string;
  durationSeconds: number;
  totalQuestions: number;
  correctCount: number;
  accuracy: number;
  answers: Record<string, string>;
}

export interface MistakeRecord {
  questionId: string;
  missCount: number;
  lastMissedAt: string;
  lastSelectedLabel: string;
}

export interface StudyTask {
  id: string;
  dayIndex: number;
  dateISO: string;
  title: string;
  kind: 'module' | 'part24' | 'mock48' | 'mistakes';
  targetId: string;
  passNumber?: number;
  estimatedMinutes: number;
  completed: boolean;
}

export interface StudyPlan {
  /** Day the plan starts (YYYY-MM-DD). Tasks are scheduled from this date to examDate. */
  startDate?: string;
  examDate: string;
  dailyHours: number;
  createdAt: string;
  generatedBy?: 'spaced' | 'ai';
  tasks: StudyTask[];
}

export interface UserProfile {
  createdAt: string;
  streakDays: number;
  lastActiveDate: string | null;
  displayName?: string;
  /** Every calendar day (YYYY-MM-DD) the user completed at least one question. */
  activeDates?: string[];
  longestStreak?: number;
}

export type ThemeMode = 'system' | 'light' | 'dark';
export type ColorPalette = 'teal' | 'ocean' | 'slate';

export interface AppSettings {
  theme: ThemeMode;
  palette: ColorPalette;
  aiProvider: 'gemini' | 'openai';
  aiModel: string;
  aiApiKey: string;
  githubToken: string;
  githubGistId: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  remindersEnabled?: boolean;
  /** Unlocked by entering the reader code in Settings. */
  readerUnlocked?: boolean;
}
