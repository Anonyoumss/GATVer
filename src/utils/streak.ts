import type { QuizAttempt, UserProfile } from '../types/gat';

const DAY_MS = 86_400_000;

function dayNumber(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

function isoFromDay(n: number): string {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

function todayISO(): string {
  const n = new Date();
  return isoFromDay(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / DAY_MS);
}

/** All unique study days: recorded active dates plus days with completed attempts. */
export function allActiveDates(profile: UserProfile | null, attempts: QuizAttempt[]): Set<string> {
  const dates = new Set<string>();
  for (const d of profile?.activeDates ?? []) dates.add(d.slice(0, 10));
  for (const a of attempts) dates.add(a.completedAt.slice(0, 10));
  if (profile?.lastActiveDate) dates.add(profile.lastActiveDate.slice(0, 10));
  return dates;
}

/** Longest run of consecutive days inside a set of YYYY-MM-DD strings. */
export function longestStreak(dates: Iterable<string>): number {
  const days = [...dates].map(dayNumber).sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let prev = -2;
  for (const d of days) {
    run = d === prev + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

/** Current streak ending today or yesterday (0 if the chain is broken). */
export function currentStreak(dates: Iterable<string>, today?: string): number {
  const set = new Set([...dates].map((d) => d.slice(0, 10)));
  let cursor = dayNumber(today ?? todayISO());
  // If today has no activity yet, the streak can still be alive through yesterday.
  if (!set.has(isoFromDay(cursor))) cursor -= 1;
  if (!set.has(isoFromDay(cursor))) return 0;
  let streak = 0;
  while (set.has(isoFromDay(cursor))) {
    streak += 1;
    cursor -= 1;
  }
  return streak;
}

/** Record today as an active day; returns an updated profile copy. */
export function recordActiveDay(profile: UserProfile, today?: string): UserProfile {
  const day = (today ?? todayISO());
  const dates = new Set((profile.activeDates ?? []).map((d) => d.slice(0, 10)));
  dates.add(day);
  const arr = [...dates].sort();
  const all = allActiveDates({ ...profile, activeDates: arr }, []);
  all.add(day);
  return {
    ...profile,
    activeDates: arr,
    streakDays: currentStreak(all, day),
    longestStreak: Math.max(profile.longestStreak ?? 0, longestStreak(all)),
    lastActiveDate: day,
  };
}
