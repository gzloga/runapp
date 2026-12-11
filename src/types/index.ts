export type Sex = 'male' | 'female';

export type ActivityLevel = 'sedentary' | 'mostly_sedentary' | 'lightly_active' | 'very_active';

export type NutritionGoal = 'fat_loss' | 'body_recomposition' | 'muscle_gain';

export type ExperienceLevel = 'beginner' | 'novice' | 'intermediate' | 'advanced';

export type MealCategory = 'desayuno' | 'comida' | 'cena' | 'snacks';

export interface UserProfile {
  name: string;
  sex: Sex;
  age: number;
  weightKg: number;
  heightCm: number;
  activityLevel: ActivityLevel;
  goal: NutritionGoal;
  experienceLevel: ExperienceLevel;
  weeklyLossRatePct: number; // default 0.75 (%)
  fatPercent: number; // 15-25 for fat_loss, 20-30 for muscle_gain/recomp
  useHeightProteinRule: boolean;
  addStravaCaloriesToTarget: boolean;
  rhr: number; // resting heart rate (bpm)
  customMhr?: number;
  ltPaceSecPerKm: number; // Lactate threshold pace (sec/km)
  waterTargetMl: number; // daily target in ml
}

export interface FoodItem {
  id: string;
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  water: number;
  servingG: number;
}

export interface MealEntry {
  id: string;
  category: MealCategory;
  foodId?: string;
  name: string;
  grams?: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  createdAt: string;
}

export interface DailyLog {
  date: string; // YYYY-MM-DD
  meals: MealEntry[];
  waterMl: number;
  clearUrineCount: number; // 0..5
  weightKg?: number;
}

export interface StravaActivity {
  id: number;
  name: string;
  type: string;
  sport_type?: string;
  start_date: string; // ISO timestamp
  distance: number; // meters
  moving_time: number; // seconds
  elapsed_time: number; // seconds
  total_elevation_gain: number; // meters
  average_speed: number; // m/s
  max_speed?: number; // m/s
  average_heartrate?: number;
  max_heartrate?: number;
  average_cadence?: number;
  calories?: number;
  source: 'strava' | 'demo' | 'manual';
}

export type StravaConnectionMode = 'demo' | 'token' | 'oauth';

export interface StravaConfig {
  mode: StravaConnectionMode;
  clientId: string;
  proxyBaseUrl: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // unix seconds
  athleteName?: string;
  lastSyncAt?: string;
}

export interface AppState {
  profile: UserProfile;
  strava: StravaConfig;
  activities: StravaActivity[];
  dailyLogs: Record<string, DailyLog>;
}

export type ActiveTab = 'today' | 'running' | 'nutrition' | 'profile';
