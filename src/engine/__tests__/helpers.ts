import { analyzeJob } from '../index';
import type { AnalysisResult, CustomSkill, Profile, Requirement } from '../types';
import { DEFAULT_PROFILE } from '../../storage/defaults';

export const analyze = (text: string, profile: Profile = DEFAULT_PROFILE, custom: CustomSkill[] = []) =>
  analyzeJob({ text }, profile, custom);

export const req = (r: AnalysisResult, key: string): Requirement | undefined =>
  r.requirements.find((x) => x.key === key);

export const keys = (r: AnalysisResult, importance?: 'required' | 'preferred') =>
  r.requirements.filter((x) => !importance || x.importance === importance).map((x) => x.key);

export const profileWith = (skills: string[], years = 3): Profile => ({ years, skills });
