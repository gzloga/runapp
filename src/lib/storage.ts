import type { ActiveTrainingPlan, AppState, DailyLog } from '../types';
import { createInitialAppState, getEnvStravaDefaults } from './demoData';

const STORAGE_KEY = 'runfuel_state_v1';

function isValidNumericClientId(val: string | undefined): boolean {
  return Boolean(val && /^\d+$/.test(val.trim()));
}

function normalizeActivePlan(plan: ActiveTrainingPlan | null | undefined): ActiveTrainingPlan | null {
  if (!plan || !plan.planId) return null;
  const keyDays = plan.trainingWeekdays || [2, 4, 0];
  return {
    ...plan,
    trainingWeekdays: keyDays,
    daysPerWeek: plan.daysPerWeek ?? 3 + (plan.extraRunWeekdays?.length || 0),
    longRunWeekday: plan.longRunWeekday ?? keyDays[2],
    extraRunWeekdays: Array.isArray(plan.extraRunWeekdays) ? plan.extraRunWeekdays : [],
    strengthWeekdays:
      Array.isArray(plan.strengthWeekdays) && plan.strengthWeekdays.length > 0
        ? plan.strengthWeekdays
        : [keyDays[0], keyDays[1]],
    completedKeys: Array.isArray(plan.completedKeys) ? plan.completedKeys : []
  };
}

export function loadAppState(): AppState {
  const fallback = createInitialAppState();
  const envDefaults = getEnvStravaDefaults();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const mergedStrava = { ...fallback.strava, ...(parsed.strava || {}) };
    if (
      isValidNumericClientId(envDefaults.clientId) &&
      !isValidNumericClientId(mergedStrava.clientId)
    ) {
      mergedStrava.clientId = envDefaults.clientId;
    }
    if (!mergedStrava.proxyBaseUrl && envDefaults.proxyBaseUrl) {
      mergedStrava.proxyBaseUrl = envDefaults.proxyBaseUrl;
    }
    return {
      profile: {
        ...fallback.profile,
        ...(parsed.profile || {}),
        carbCycling: {
          ...fallback.profile.carbCycling,
          ...(parsed.profile?.carbCycling || {})
        }
      },
      strava: mergedStrava,
      activities: Array.isArray(parsed.activities) ? parsed.activities : fallback.activities,
      dailyLogs:
        parsed.dailyLogs && typeof parsed.dailyLogs === 'object'
          ? parsed.dailyLogs
          : fallback.dailyLogs,
      favoriteFoodIds: Array.isArray(parsed.favoriteFoodIds)
        ? parsed.favoriteFoodIds
        : fallback.favoriteFoodIds,
      recentFoodIds: Array.isArray(parsed.recentFoodIds) ? parsed.recentFoodIds : [],
      customRecipes: Array.isArray(parsed.customRecipes) ? parsed.customRecipes : [],
      activePlan: normalizeActivePlan(parsed.activePlan)
    };
  } catch {
    return fallback;
  }
}

export function saveAppState(state: AppState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function ensureDailyLog(dailyLogs: Record<string, DailyLog>, date: string): DailyLog {
  return (
    dailyLogs[date] || {
      date,
      meals: [],
      waterMl: 0,
      clearUrineCount: 0
    }
  );
}

export function exportStateJson(state: AppState): string {
  return JSON.stringify(state, null, 2);
}

export function importStateJson(jsonText: string): AppState {
  const parsed = JSON.parse(jsonText) as Partial<AppState>;
  if (!parsed || typeof parsed !== 'object' || !parsed.profile) {
    throw new Error('El archivo JSON no tiene el formato válido de RunFuel.');
  }
  const fallback = createInitialAppState();
  return {
    profile: {
      ...fallback.profile,
      ...parsed.profile,
      carbCycling: {
        ...fallback.profile.carbCycling,
        ...(parsed.profile.carbCycling || {})
      }
    },
    strava: { ...fallback.strava, ...(parsed.strava || {}) },
    activities: Array.isArray(parsed.activities) ? parsed.activities : [],
    dailyLogs: parsed.dailyLogs && typeof parsed.dailyLogs === 'object' ? parsed.dailyLogs : {},
    favoriteFoodIds: Array.isArray(parsed.favoriteFoodIds)
      ? parsed.favoriteFoodIds
      : fallback.favoriteFoodIds,
    recentFoodIds: Array.isArray(parsed.recentFoodIds) ? parsed.recentFoodIds : [],
    customRecipes: Array.isArray(parsed.customRecipes) ? parsed.customRecipes : [],
    activePlan: normalizeActivePlan(parsed.activePlan)
  };
}
