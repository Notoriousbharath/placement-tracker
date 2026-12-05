/** Thin typed wrapper around chrome.storage.local. All data stays on this device. */
import { ENGINE_VERSION } from '../engine';
import type { CustomSkill, Profile } from '../engine/types';
import { DEFAULT_PROFILE } from './defaults';
import { rescoreJobs } from './jobs';
import type { SeenRecord } from './seen';
import type { SavedJob } from './types';

export interface AppData {
  profile: Profile;
  customSkills: CustomSkill[];
  jobs: SavedJob[];
}

export async function loadAll(): Promise<AppData> {
  const raw = await chrome.storage.local.get(['profile', 'customSkills', 'jobs']);
  const profile = (raw.profile as Profile | undefined) ?? DEFAULT_PROFILE;
  const customSkills = (raw.customSkills as CustomSkill[] | undefined) ?? [];
  let jobs = (raw.jobs as SavedJob[] | undefined) ?? [];

  // Re-score automatically after an engine upgrade.
  if (jobs.some((j) => j.engineVersion !== ENGINE_VERSION)) {
    jobs = rescoreJobs(jobs, profile, customSkills);
    await chrome.storage.local.set({ jobs });
  }
  return { profile, customSkills, jobs };
}

export const saveJobs = (jobs: SavedJob[]) => chrome.storage.local.set({ jobs });

/** Repost tracker records (see seen.ts). */
export async function loadSeen(): Promise<SeenRecord[]> {
  const raw = await chrome.storage.local.get('seen');
  return (raw.seen as SeenRecord[] | undefined) ?? [];
}

export const saveSeen = (seen: SeenRecord[]) => chrome.storage.local.set({ seen });

/** Job Safety Check is on unless the user turned it off. */
export const safetyEnabled = (p: Profile) => p.safetyCheck !== false;

export const saveCustomSkills = (customSkills: CustomSkill[]) => chrome.storage.local.set({ customSkills });

/** Save profile + custom skills and re-score every saved job. */
export async function saveProfile(profile: Profile, customSkills: CustomSkill[]): Promise<SavedJob[]> {
  const raw = await chrome.storage.local.get('jobs');
  const jobs = rescoreJobs((raw.jobs as SavedJob[] | undefined) ?? [], profile, customSkills);
  await chrome.storage.local.set({ profile, customSkills, jobs });
  return jobs;
}

/** Subscribe to storage changes (used by the tracker page to stay in sync with the popup). */
export function onDataChanged(cb: () => void): () => void {
  const listener = (_: unknown, area: string) => {
    if (area === 'local') cb();
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}

/** Make a custom skill id from a name. */
export const customId = (name: string) =>
  'custom:' +
  name
    .toLowerCase()
    .replace(/[^a-z0-9+#.]+/g, '-')
    .replace(/^-|-$/g, '');
