import type {
  AppSettings,
  MistakeRecord,
  QuizAttempt,
  StudyPlan,
  UserProfile,
} from '../types/gat';
import { deviceId } from './storage';

/** Optional PocketBase cloud sync.
 *  localStorage remains the source of truth; when VITE_POCKETBASE_URL (or the
 *  Settings field) is configured, progress is mirrored to a PocketBase server
 *  keyed by an anonymous per-device id. All functions fail silently offline. */

function baseUrl(settings: AppSettings): string {
  return (settings.pocketbaseUrl ?? '').trim().replace(/\/+$/, '');
}

export function cloudEnabled(settings: AppSettings): boolean {
  return baseUrl(settings).length > 0;
}

async function pb<T = Record<string, unknown>>(
  settings: AppSettings,
  path: string,
  init?: RequestInit
): Promise<T | null> {
  const url = baseUrl(settings);
  if (!url) return null;
  try {
    const res = await fetch(`${url}/api/collections/${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

interface PbList<T> {
  items: T[];
}
interface PbRecord {
  id: string;
  device?: string;
  attempt_id?: string;
  question_id?: string;
  payload?: unknown;
  miss_count?: number;
  last_missed_at?: string;
  last_selected_label?: string;
  created?: string;
}

const device = () => deviceId();

async function upsert(
  settings: AppSettings,
  collection: string,
  filter: string,
  body: Record<string, unknown>
): Promise<void> {
  const list = await pb<PbList<PbRecord>>(
    settings,
    `${collection}/records?filter=${encodeURIComponent(filter)}&perPage=1`
  );
  const existing = list?.items?.[0];
  if (existing) {
    await pb(settings, `${collection}/records/${existing.id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  } else {
    await pb(settings, `${collection}/records`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }
}

/** Fire-and-forget: mirror one finished attempt to the cloud. */
export function pushAttempt(settings: AppSettings, attempt: QuizAttempt): void {
  if (!cloudEnabled(settings)) return;
  void upsert(
    settings,
    'gatver_attempts',
    `device='${device()}' && attempt_id='${attempt.id}'`,
    { device: device(), attempt_id: attempt.id, payload: attempt }
  );
}

/** Fire-and-forget: mirror the full mistake notebook (per-question rows). */
export function pushMistakes(
  settings: AppSettings,
  mistakes: Record<string, MistakeRecord>
): void {
  if (!cloudEnabled(settings)) return;
  for (const m of Object.values(mistakes)) {
    void upsert(
      settings,
      'gatver_mistakes',
      `device='${device()}' && question_id='${m.questionId}'`,
      {
        device: device(),
        question_id: m.questionId,
        miss_count: m.missCount,
        last_missed_at: m.lastMissedAt,
        last_selected_label: m.lastSelectedLabel,
      }
    );
  }
}

export function pushPlan(settings: AppSettings, plan: StudyPlan | null): void {
  if (!cloudEnabled(settings) || !plan) return;
  void upsert(settings, 'gatver_plan', `device='${device()}'`, {
    device: device(),
    payload: plan,
  });
}

export function pushProfile(settings: AppSettings, profile: UserProfile | null): void {
  if (!cloudEnabled(settings) || !profile) return;
  void upsert(settings, 'gatver_profile', `device='${device()}'`, {
    device: device(),
    payload: profile,
  });
}

export interface CloudSnapshot {
  attempts: QuizAttempt[];
  mistakes: Record<string, MistakeRecord>;
  plan: StudyPlan | null;
  profile: UserProfile | null;
}

/** Pull everything stored for this device. Returns null when unavailable. */
export async function pullAll(settings: AppSettings): Promise<CloudSnapshot | null> {
  if (!cloudEnabled(settings)) return null;
  const dev = device();
  const filter = encodeURIComponent(`device='${dev}'`);

  const [attRes, misRes, planRes, profRes] = await Promise.all([
    pb<PbList<PbRecord>>(settings, `gatver_attempts/records?filter=${filter}&perPage=500&sort=-created`),
    pb<PbList<PbRecord>>(settings, `gatver_mistakes/records?filter=${filter}&perPage=500`),
    pb<PbList<PbRecord>>(settings, `gatver_plan/records?filter=${filter}&perPage=1&sort=-created`),
    pb<PbList<PbRecord>>(settings, `gatver_profile/records?filter=${filter}&perPage=1&sort=-created`),
  ]);

  if (!attRes && !misRes && !planRes && !profRes) return null;

  const attempts: QuizAttempt[] = (attRes?.items ?? [])
    .map((r) => r.payload as QuizAttempt | undefined)
    .filter((a): a is QuizAttempt => Boolean(a?.id));

  const mistakes: Record<string, MistakeRecord> = {};
  for (const r of misRes?.items ?? []) {
    if (!r.question_id) continue;
    mistakes[r.question_id] = {
      questionId: r.question_id,
      missCount: r.miss_count ?? 0,
      lastMissedAt: r.last_missed_at ?? '',
      lastSelectedLabel: r.last_selected_label ?? '',
    };
  }

  return {
    attempts,
    mistakes,
    plan: (planRes?.items?.[0]?.payload as StudyPlan | undefined) ?? null,
    profile: (profRes?.items?.[0]?.payload as UserProfile | undefined) ?? null,
  };
}
