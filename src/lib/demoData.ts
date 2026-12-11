import type { AppState, DailyLog, StravaActivity, UserProfile } from '../types';

export function formatLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysAgoIso(daysAgo: number, hour = 8): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 15, 0, 0);
  return d.toISOString();
}

function daysAgoDateKey(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return formatLocalDateKey(d);
}

export const DEFAULT_PROFILE: UserProfile = {
  name: 'Corredor/a',
  sex: 'male',
  age: 32,
  weightKg: 74,
  heightCm: 177,
  activityLevel: 'lightly_active',
  goal: 'body_recomposition',
  experienceLevel: 'intermediate',
  weeklyLossRatePct: 0.75,
  fatPercent: 22,
  useHeightProteinRule: false,
  addStravaCaloriesToTarget: false,
  carbCycling: {
    enabled: false,
    trainingDayBoostPct: 12,
    restDayDropPct: 10
  },
  rhr: 54,
  ltPaceSecPerKm: 285, // 4:45/km
  waterTargetMl: 2500
};

export function createDemoActivities(): StravaActivity[] {
  return [
    {
      id: 900101,
      name: 'Rodaje suave base aeróbica',
      type: 'Run',
      sport_type: 'Run',
      start_date: daysAgoIso(1, 7),
      distance: 8200,
      moving_time: 2820, // 47 min (~5:44/km)
      elapsed_time: 2860,
      total_elevation_gain: 48,
      average_speed: 8200 / 2820,
      average_heartrate: 138,
      max_heartrate: 149,
      average_cadence: 86,
      calories: 615,
      source: 'demo'
    },
    {
      id: 900102,
      name: 'Tempo 25 min @ Umbral LT',
      type: 'Run',
      sport_type: 'Run',
      start_date: daysAgoIso(3, 18),
      distance: 10100,
      moving_time: 2940, // 49 min (~4:51/km)
      elapsed_time: 3000,
      total_elevation_gain: 62,
      average_speed: 10100 / 2940,
      average_heartrate: 164,
      max_heartrate: 176,
      average_cadence: 90,
      calories: 765,
      source: 'demo'
    },
    {
      id: 900103,
      name: 'Tirada larga fin de semana',
      type: 'Run',
      sport_type: 'Run',
      start_date: daysAgoIso(5, 9),
      distance: 17400,
      moving_time: 5880, // 98 min (~5:38/km)
      elapsed_time: 5980,
      total_elevation_gain: 145,
      average_speed: 17400 / 5880,
      average_heartrate: 144,
      max_heartrate: 158,
      average_cadence: 85,
      calories: 1320,
      source: 'demo'
    },
    {
      id: 900104,
      name: 'Series 5 × 1000 m VO₂ máx',
      type: 'Run',
      sport_type: 'Run',
      start_date: daysAgoIso(8, 19),
      distance: 9200,
      moving_time: 2580,
      elapsed_time: 2940,
      total_elevation_gain: 30,
      average_speed: 9200 / 2580,
      average_heartrate: 171,
      max_heartrate: 184,
      average_cadence: 92,
      calories: 710,
      source: 'demo'
    },
    {
      id: 900105,
      name: 'Rodaje regenerativo',
      type: 'Run',
      sport_type: 'Run',
      start_date: daysAgoIso(10, 8),
      distance: 6400,
      moving_time: 2280,
      elapsed_time: 2310,
      total_elevation_gain: 25,
      average_speed: 6400 / 2280,
      average_heartrate: 134,
      max_heartrate: 142,
      average_cadence: 84,
      calories: 480,
      source: 'demo'
    },
    {
      id: 900106,
      name: 'Tirada larga base',
      type: 'Run',
      sport_type: 'Run',
      start_date: daysAgoIso(12, 9),
      distance: 15000,
      moving_time: 5130,
      elapsed_time: 5200,
      total_elevation_gain: 110,
      average_speed: 15000 / 5130,
      average_heartrate: 141,
      max_heartrate: 152,
      average_cadence: 85,
      calories: 1140,
      source: 'demo'
    }
  ];
}

export function createDemoDailyLogs(): Record<string, DailyLog> {
  const today = formatLocalDateKey();
  const logs: Record<string, DailyLog> = {};

  // 10 days of realistic morning weights for weekly average comparison
  const sampleWeights = [74.6, 74.4, 74.5, 74.3, 74.2, 74.4, 74.1, 74.0, 73.9, 74.0];
  for (let i = 9; i >= 0; i--) {
    const key = daysAgoDateKey(i);
    logs[key] = {
      date: key,
      meals: [],
      waterMl: i === 0 ? 1250 : 2500,
      clearUrineCount: i === 0 ? 2 : 5,
      weightKg: sampleWeights[9 - i]
    };
  }

  logs[today] = {
    ...logs[today],
    meals: [
      {
        id: 'demo-meal-1',
        category: 'desayuno',
        foodId: 'platano',
        name: 'Plátano',
        grams: 120,
        kcal: 113,
        protein: 1.4,
        carbs: 24,
        fat: 0.4,
        fiber: 4.1,
        createdAt: new Date().toISOString()
      },
      {
        id: 'demo-meal-2',
        category: 'desayuno',
        foodId: 'huevo-de-gallina',
        name: 'Huevo de gallina',
        grams: 112,
        kcal: 168,
        protein: 14,
        carbs: 0,
        fat: 12.4,
        fiber: 0,
        createdAt: new Date().toISOString()
      },
      {
        id: 'demo-meal-3',
        category: 'comida',
        foodId: 'arroz-blanco',
        name: 'Arroz blanco',
        grams: 100,
        kcal: 381,
        protein: 7,
        carbs: 86,
        fat: 0.9,
        fiber: 0.2,
        createdAt: new Date().toISOString()
      }
    ]
  };

  return logs;
}

export function getEnvStravaDefaults(): { clientId: string; proxyBaseUrl: string } {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return {
    clientId: env?.VITE_STRAVA_CLIENT_ID?.trim() || '',
    proxyBaseUrl: env?.VITE_STRAVA_PROXY_URL?.trim() || ''
  };
}

export function createInitialAppState(): AppState {
  const envDefaults = getEnvStravaDefaults();
  return {
    profile: { ...DEFAULT_PROFILE },
    strava: {
      mode: 'demo',
      clientId: envDefaults.clientId,
      proxyBaseUrl: envDefaults.proxyBaseUrl,
      accessToken: '',
      refreshToken: '',
      expiresAt: 0,
      athleteName: 'Modo Demo'
    },
    activities: createDemoActivities(),
    dailyLogs: createDemoDailyLogs(),
    favoriteFoodIds: ['platano', 'huevo-de-gallina', 'arroz-blanco'],
    recentFoodIds: [],
    customRecipes: [],
    activePlan: null
  };
}
