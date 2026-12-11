import type {
  ActivityLevel,
  DailyLog,
  ExperienceLevel,
  Micronutrients,
  NutritionGoal,
  Sex,
  UserProfile
} from '../types';

export const ACTIVITY_MULTIPLIERS: Record<
  ActivityLevel,
  { multiplier: number; label: string; description: string }
> = {
  sedentary: {
    multiplier: 1.15,
    label: 'Sedentario/a',
    description: 'Poco o nada de ejercicio'
  },
  mostly_sedentary: {
    multiplier: 1.35,
    label: 'Mayormente sedentario/a',
    description: 'Trabajo de oficina + 3–6 días de entreno'
  },
  lightly_active: {
    multiplier: 1.55,
    label: 'Ligeramente activo/a',
    description: 'Actividad diaria ligera + 3–6 días de entreno'
  },
  very_active: {
    multiplier: 1.75,
    label: 'Muy activo/a',
    description: 'Actividad diaria muy intensa + 3–6 días de entreno'
  }
};

export const MONTHLY_GAIN_RATE: Record<ExperienceLevel, { decimal: number; label: string }> = {
  beginner: { decimal: 0.02, label: 'Principiante (+2 %/mes)' },
  novice: { decimal: 0.015, label: 'Novato/a (+1,5 %/mes)' },
  intermediate: { decimal: 0.01, label: 'Intermedio/a (+1 %/mes)' },
  advanced: { decimal: 0.005, label: 'Avanzado/a (+0,5 %/mes)' }
};

export const GOAL_LABELS: Record<NutritionGoal, string> = {
  fat_loss: 'Definición / Pérdida de grasa',
  body_recomposition: 'Mantenimiento / Recomposición',
  muscle_gain: 'Volumen / Ganancia muscular'
};

const HEIGHT_PROTEIN_CHART: Array<{ heightCm: number; proteinG: number }> = [
  { heightCm: 157.5, proteinG: 120 },
  { heightCm: 162.5, proteinG: 131 },
  { heightCm: 167.5, proteinG: 143 },
  { heightCm: 172.5, proteinG: 155 },
  { heightCm: 177.5, proteinG: 167 },
  { heightCm: 182.5, proteinG: 180 },
  { heightCm: 187.5, proteinG: 190 },
  { heightCm: 192.5, proteinG: 203 }
];

function roundTo5(val: number): number {
  return Math.round(val / 5) * 5;
}

export function calculateBMR(sex: Sex, weightKg: number, heightCm: number, age: number): number {
  if (sex === 'male') {
    return 66 + 13.7 * weightKg + 5.0 * heightCm - 6.8 * age;
  }
  return 655 + 9.6 * weightKg + 1.8 * heightCm - 4.7 * age;
}

export function calculateTDEE(bmr: number, activityLevel: ActivityLevel): number {
  return bmr * ACTIVITY_MULTIPLIERS[activityLevel].multiplier;
}

export function calculateTargetCalories(tdee: number, profile: UserProfile): number {
  if (profile.goal === 'fat_loss') {
    const rateDecimal = Math.max(0.1, Math.min(1.2, profile.weeklyLossRatePct)) / 100;
    const deficit = profile.weightKg * rateDecimal * 1100;
    return Math.max(1200, Math.round(tdee - deficit));
  }
  if (profile.goal === 'muscle_gain') {
    const monthlyDecimal = MONTHLY_GAIN_RATE[profile.experienceLevel].decimal;
    const surplus = profile.weightKg * monthlyDecimal * 330;
    return Math.round(tdee + surplus);
  }
  return Math.round(tdee);
}

export function estimateProteinByHeight(heightCm: number): number {
  if (heightCm <= HEIGHT_PROTEIN_CHART[0].heightCm) {
    return HEIGHT_PROTEIN_CHART[0].proteinG;
  }
  const last = HEIGHT_PROTEIN_CHART[HEIGHT_PROTEIN_CHART.length - 1];
  if (heightCm >= last.heightCm) {
    return last.proteinG;
  }
  for (let i = 0; i < HEIGHT_PROTEIN_CHART.length - 1; i++) {
    const a = HEIGHT_PROTEIN_CHART[i];
    const b = HEIGHT_PROTEIN_CHART[i + 1];
    if (heightCm >= a.heightCm && heightCm <= b.heightCm) {
      const t = (heightCm - a.heightCm) / (b.heightCm - a.heightCm);
      return Math.round(a.proteinG + t * (b.proteinG - a.proteinG));
    }
  }
  return 150;
}

export interface NutritionTargets {
  bmr: number;
  tdee: number;
  baseTargetKcal: number;
  targetKcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  fiberG: number;
  fruitCups: number;
  vegCups: number;
}

export function calculateNutritionTargets(
  profile: UserProfile,
  extraStravaKcal = 0
): NutritionTargets {
  const bmr = Math.round(calculateBMR(profile.sex, profile.weightKg, profile.heightCm, profile.age));
  const tdee = Math.round(calculateTDEE(bmr, profile.activityLevel));
  const baseTargetKcal = calculateTargetCalories(tdee, profile);
  const targetKcal = baseTargetKcal + (profile.addStravaCaloriesToTarget ? Math.round(extraStravaKcal) : 0);

  // Protein: 2.2 g/kg (1.0 g/lb) standard, or height-based override for overweight/obesity
  const rawProteinG = profile.useHeightProteinRule
    ? estimateProteinByHeight(profile.heightCm)
    : profile.weightKg * 2.2;
  const proteinG = roundTo5(rawProteinG);
  const proteinKcal = proteinG * 4;

  // Fat: 15-25% (fat_loss) or 20-30% (muscle_gain/recomp), respecting min 0.5 g/kg
  const minFatG = profile.weightKg * 0.5;
  const clampedFatPct =
    profile.goal === 'fat_loss'
      ? Math.max(15, Math.min(25, profile.fatPercent))
      : Math.max(20, Math.min(30, profile.fatPercent));
  const rawFatG = Math.max(minFatG, (targetKcal * (clampedFatPct / 100)) / 9);
  const fatG = roundTo5(rawFatG);
  const fatKcal = fatG * 9;

  // Carbs: remaining calories, respecting min 1.0 g/kg when budget allows
  const minCarbsG = profile.weightKg * 1.0;
  const remainingKcal = Math.max(0, targetKcal - proteinKcal - fatKcal);
  const rawCarbsG = Math.max(minCarbsG, remainingKcal / 4);
  const carbsG = roundTo5(rawCarbsG);

  // Fiber: 14 g per 1000 kcal (US guideline from micronutrientes_y_agua.json)
  const fiberG = Math.round((targetKcal / 1000) * 14);

  // Fruit & Veg cups by intake bracket
  let fruitCups = 2;
  let vegCups = 2;
  if (targetKcal >= 3000) {
    fruitCups = 4;
    vegCups = 4;
  } else if (targetKcal >= 2000) {
    fruitCups = 3;
    vegCups = 3;
  }

  return {
    bmr,
    tdee,
    baseTargetKcal,
    targetKcal,
    proteinG,
    fatG,
    carbsG,
    fiberG,
    fruitCups,
    vegCups
  };
}

export interface DailyMacrosSummary {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

export function sumDailyMeals(log: DailyLog | undefined): DailyMacrosSummary {
  if (!log) return { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
  return log.meals.reduce<DailyMacrosSummary>(
    (acc, item) => ({
      kcal: Math.round(acc.kcal + item.kcal),
      protein: Math.round((acc.protein + item.protein) * 10) / 10,
      carbs: Math.round((acc.carbs + item.carbs) * 10) / 10,
      fat: Math.round((acc.fat + item.fat) * 10) / 10,
      fiber: Math.round((acc.fiber + item.fiber) * 10) / 10
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }
  );
}

export interface WeightPoint {
  date: string;
  weightKg: number;
}

export interface WeightTrendAnalysis {
  points: WeightPoint[];
  latestWeight?: number;
  currentWeekAvg?: number;
  previousWeekAvg?: number;
  weeklyDeltaKg?: number;
  weeklyDeltaPct?: number;
  status: 'insufficient' | 'on_track' | 'too_fast' | 'plateau_or_slow' | 'gaining_fast';
  headline: string;
  advice: string;
}

function getIsoWeekKey(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((dt.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function analyzeWeightTrend(
  dailyLogs: Record<string, DailyLog>,
  profile: UserProfile
): WeightTrendAnalysis {
  const points: WeightPoint[] = Object.values(dailyLogs)
    .filter((l): l is DailyLog & { weightKg: number } => typeof l.weightKg === 'number' && l.weightKg > 20)
    .map((l) => ({ date: l.date, weightKg: l.weightKg }))
    .sort((a, b) => a.date.localeCompare(b.date));

  if (points.length === 0) {
    return {
      points: [],
      status: 'insufficient',
      headline: 'Sin registros de peso aún',
      advice:
        'Pésate en ayunas cada mañana tras ir al baño. El libro recomienda evaluar medias semanales durante 3–4 semanas antes de ajustar calorías.'
    };
  }

  const latestWeight = points[points.length - 1].weightKg;

  // Group by ISO week
  const weekMap = new Map<string, number[]>();
  for (const p of points) {
    const wk = getIsoWeekKey(p.date);
    const list = weekMap.get(wk) || [];
    list.push(p.weightKg);
    weekMap.set(wk, list);
  }
  const weeks = Array.from(weekMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  const avg = (arr: number[]) => Math.round((arr.reduce((s, v) => s + v, 0) / arr.length) * 100) / 100;

  const currentWeekAvg = avg(weeks[weeks.length - 1][1]);
  if (weeks.length < 2) {
    return {
      points,
      latestWeight,
      currentWeekAvg,
      status: 'insufficient',
      headline: `Media semanal actual: ${currentWeekAvg.toFixed(1)} kg`,
      advice:
        'Registra tu peso durante al menos 2 semanas completas para comparar medias semanales sin ruido por retención de agua o glucógeno.'
    };
  }

  const previousWeekAvg = avg(weeks[weeks.length - 2][1]);
  const weeklyDeltaKg = Math.round((currentWeekAvg - previousWeekAvg) * 100) / 100;
  const weeklyDeltaPct = Math.round((weeklyDeltaKg / previousWeekAvg) * 10000) / 100;

  if (profile.goal === 'fat_loss') {
    if (weeklyDeltaPct <= -1.0) {
      return {
        points,
        latestWeight,
        currentWeekAvg,
        previousWeekAvg,
        weeklyDeltaKg,
        weeklyDeltaPct,
        status: 'too_fast',
        headline: `Bajando ${Math.abs(weeklyDeltaPct).toFixed(2)} %/sem (rápido)`,
        advice:
          'Superas el -1 % semanal recomendado. Para proteger músculo y rendimiento al correr, valora subir +200 a +250 kcal/día si se repite 2–3 semanas.'
      };
    }
    if (weeklyDeltaPct <= -0.3) {
      return {
        points,
        latestWeight,
        currentWeekAvg,
        previousWeekAvg,
        weeklyDeltaKg,
        weeklyDeltaPct,
        status: 'on_track',
        headline: `Ritmo óptimo (${weeklyDeltaPct.toFixed(2)} %/sem)`,
        advice:
          'Pérdida en el rango ideal (~0,5–0,75 % semanal). Mantén tus calorías actuales y sigue promediando tu peso diario.'
      };
    }
    return {
      points,
      latestWeight,
      currentWeekAvg,
      previousWeekAvg,
      weeklyDeltaKg,
      weeklyDeltaPct,
      status: 'plateau_or_slow',
      headline: `Cambio semanal: ${weeklyDeltaPct >= 0 ? '+' : ''}${weeklyDeltaPct.toFixed(2)} %`,
      advice:
        'Si llevas 3–4 semanas estancado/a, recorta 200–250 kcal/día. Si el parón es repentino, puede ser retención hídrica ("efecto whoosh"): prioriza sueño y evita recortar de golpe.'
    };
  }

  if (profile.goal === 'muscle_gain') {
    const targetWeeklyPct = (MONTHLY_GAIN_RATE[profile.experienceLevel].decimal * 100) / 4;
    if (weeklyDeltaPct > targetWeeklyPct * 1.6) {
      return {
        points,
        latestWeight,
        currentWeekAvg,
        previousWeekAvg,
        weeklyDeltaKg,
        weeklyDeltaPct,
        status: 'gaining_fast',
        headline: `Subida rápida (+${weeklyDeltaPct.toFixed(2)} %/sem)`,
        advice:
          'Estás ganando peso por encima del ritmo objetivo para tu nivel. Reduce 100–150 kcal/día tras validar 3–4 semanas para limitar grasa extra.'
      };
    }
    if (weeklyDeltaPct >= targetWeeklyPct * 0.4) {
      return {
        points,
        latestWeight,
        currentWeekAvg,
        previousWeekAvg,
        weeklyDeltaKg,
        weeklyDeltaPct,
        status: 'on_track',
        headline: `Progreso controlado (+${weeklyDeltaPct.toFixed(2)} %/sem)`,
        advice:
          'Superávit bien ajustado para ganar masa magra sin exceso de grasa. Mantén la ingesta y evalúa la tendencia mensual.'
      };
    }
    return {
      points,
      latestWeight,
      currentWeekAvg,
      previousWeekAvg,
      weeklyDeltaKg,
      weeklyDeltaPct,
      status: 'plateau_or_slow',
      headline: `Subida lenta (${weeklyDeltaPct >= 0 ? '+' : ''}${weeklyDeltaPct.toFixed(2)} %/sem)`,
      advice:
        'Si tras 3–4 semanas no alcanzas el ritmo mensual objetivo, añade +100 a +150 kcal/día (principalmente en carbohidratos para tus rodajes).'
    };
  }

  // Body recomposition / maintenance
  if (Math.abs(weeklyDeltaPct) <= 0.35) {
    return {
      points,
      latestWeight,
      currentWeekAvg,
      previousWeekAvg,
      weeklyDeltaKg,
      weeklyDeltaPct,
      status: 'on_track',
      headline: `Peso estable (${weeklyDeltaPct >= 0 ? '+' : ''}${weeklyDeltaPct.toFixed(2)} %/sem)`,
      advice: 'Tu peso medio semanal se mantiene estable en mantenimiento/recomposición.'
    };
  }

  return {
    points,
    latestWeight,
    currentWeekAvg,
    previousWeekAvg,
    weeklyDeltaKg,
    weeklyDeltaPct,
    status: 'plateau_or_slow',
    headline: `Variación semanal: ${weeklyDeltaPct >= 0 ? '+' : ''}${weeklyDeltaPct.toFixed(2)} %`,
    advice:
      'Oscilaciones puntuales pueden deberse a glucógeno e hidratación. Observa 3–4 semanas antes de ajustar tus calorías.'
  };
}

export interface HydrationStatus {
  waterMl: number;
  targetMl: number;
  pct: number;
  clearUrineCount: number;
  urineTarget: number;
  statusLabel: string;
}

export function getHydrationStatus(
  waterMl: number,
  clearUrineCount: number,
  targetMl: number
): HydrationStatus {
  const pct = Math.min(100, Math.round((waterMl / Math.max(500, targetMl)) * 100));
  let statusLabel = 'Empieza a hidratarte desde la mañana';
  if (clearUrineCount >= 5) {
    statusLabel = 'Protocolo 5× orina clara cumplido';
  } else if (clearUrineCount >= 3 || pct >= 70) {
    statusLabel = 'Buen ritmo de hidratación; bebe según sed antes de correr';
  } else if (waterMl > 0) {
    statusLabel = 'Busca orina clara hacia el mediodía (5 veces/día)';
  }

  return {
    waterMl,
    targetMl,
    pct,
    clearUrineCount,
    urineTarget: 5,
    statusLabel
  };
}

export interface CycledNutritionResult extends NutritionTargets {
  cyclingLabel: string | null;
  dayType: 'training' | 'long_run' | 'rest';
  periWorkoutTip: string | null;
  trainingDayKcal: number;
  restDayKcal: number;
  trainingDayCarbsG: number;
  restDayCarbsG: number;
}

export function calculateCycledTargets(
  profile: UserProfile,
  dayType: 'training' | 'long_run' | 'rest',
  trainingDaysPerWeek = 3,
  extraStravaKcal = 0
): CycledNutritionResult {
  const base = calculateNutritionTargets(profile, 0);
  const safeTrainDays = Math.max(1, Math.min(6, trainingDaysPerWeek));
  const restDays = 7 - safeTrainDays;
  const maxDropFor20Cap = (0.2 * safeTrainDays) / restDays;
  const requestedDrop = Math.min(0.2, Math.max(0, (profile.carbCycling?.restDayDropPct ?? 10) / 100));
  const effectiveDrop = Math.min(requestedDrop, maxDropFor20Cap);

  const restDayKcal = Math.max(1200, Math.round(base.baseTargetKcal * (1 - effectiveDrop)));
  const trainingDayKcal = Math.round(
    (base.baseTargetKcal * 7 - restDayKcal * restDays) / safeTrainDays
  );

  const buildDayMacros = (kcal: number, fatDeltaG: number) => {
    const minFatG = profile.weightKg * 0.5;
    const fatG = Math.max(roundTo5(minFatG), base.fatG + fatDeltaG);
    const minCarbsG = profile.weightKg * 1.0;
    const rem = Math.max(0, kcal - base.proteinG * 4 - fatG * 9);
    const carbsG = Math.max(roundTo5(minCarbsG), roundTo5(rem / 4));
    return { fatG, carbsG };
  };

  const trainMacros = buildDayMacros(trainingDayKcal, -5);
  const restMacros = buildDayMacros(restDayKcal, 5);

  const enabled = Boolean(profile.carbCycling?.enabled);
  const stravaBonus = profile.addStravaCaloriesToTarget ? Math.round(extraStravaKcal) : 0;

  let activeKcal = base.baseTargetKcal + stravaBonus;
  let activeFatG = base.fatG;
  let activeCarbsG = base.carbsG;
  let cyclingLabel: string | null = null;

  if (enabled) {
    if (dayType === 'rest') {
      activeKcal = restDayKcal + stravaBonus;
      activeFatG = restMacros.fatG;
      activeCarbsG = restMacros.carbsG;
      cyclingLabel = `Día descanso (-${Math.round(effectiveDrop * 100)}% kcal)`;
    } else {
      activeKcal = trainingDayKcal + stravaBonus;
      activeFatG = trainMacros.fatG;
      activeCarbsG = trainMacros.carbsG;
      cyclingLabel =
        dayType === 'long_run' ? 'Tirada larga (+carbos)' : 'Día entreno (+carbos)';
    }
    if (stravaBonus > 0) {
      activeCarbsG = roundTo5(activeCarbsG + stravaBonus / 4);
    }
  } else if (stravaBonus > 0) {
    const withStrava = calculateNutritionTargets(profile, stravaBonus);
    activeKcal = withStrava.targetKcal;
    activeFatG = withStrava.fatG;
    activeCarbsG = withStrava.carbsG;
  }

  let periWorkoutTip: string | null = null;
  if (dayType !== 'rest') {
    const postCho = Math.round(profile.weightKg * 1.5);
    const postPro = Math.round(profile.weightKg * 0.3);
    periWorkoutTip =
      dayType === 'long_run'
        ? `Tirada larga: come 2–3 h antes; si supera 90 min toma 30–60 g de carbohidratos/h y tras acabar (<2 h) ~${postCho} g carbos + ${postPro} g proteína.`
        : `Día de carrera: come 2–3 h antes y recupera (<2 h) con ~${postCho} g carbohidratos + ${postPro} g proteína.`;
  }

  return {
    ...base,
    targetKcal: activeKcal,
    fatG: activeFatG,
    carbsG: activeCarbsG,
    cyclingLabel,
    dayType,
    periWorkoutTip,
    trainingDayKcal,
    restDayKcal,
    trainingDayCarbsG: trainMacros.carbsG,
    restDayCarbsG: restMacros.carbsG
  };
}

export const EMPTY_MICROS: Micronutrients = {
  iron: 0,
  calcium: 0,
  magnesium: 0,
  zinc: 0,
  sodium: 0,
  potassium: 0,
  vitC: 0,
  vitD: 0
};

export function scaleMicros(micros: Micronutrients | undefined, factor: number): Micronutrients {
  if (!micros) return { ...EMPTY_MICROS };
  return {
    iron: Math.round(micros.iron * factor * 100) / 100,
    calcium: Math.round(micros.calcium * factor * 10) / 10,
    magnesium: Math.round(micros.magnesium * factor * 10) / 10,
    zinc: Math.round(micros.zinc * factor * 100) / 100,
    sodium: Math.round(micros.sodium * factor * 10) / 10,
    potassium: Math.round(micros.potassium * factor * 10) / 10,
    vitC: Math.round(micros.vitC * factor * 10) / 10,
    vitD: Math.round(micros.vitD * factor * 100) / 100
  };
}

export function sumDailyMicros(log: DailyLog | undefined): Micronutrients {
  if (!log) return { ...EMPTY_MICROS };
  return log.meals.reduce<Micronutrients>(
    (acc, m) => {
      const x = m.micros;
      if (!x) return acc;
      return {
        iron: Math.round((acc.iron + x.iron) * 100) / 100,
        calcium: Math.round((acc.calcium + x.calcium) * 10) / 10,
        magnesium: Math.round((acc.magnesium + x.magnesium) * 10) / 10,
        zinc: Math.round((acc.zinc + x.zinc) * 100) / 100,
        sodium: Math.round((acc.sodium + x.sodium) * 10) / 10,
        potassium: Math.round((acc.potassium + x.potassium) * 10) / 10,
        vitC: Math.round((acc.vitC + x.vitC) * 10) / 10,
        vitD: Math.round((acc.vitD + x.vitD) * 100) / 100
      };
    },
    { ...EMPTY_MICROS }
  );
}

export interface MicroRdiItem {
  key: keyof Micronutrients;
  label: string;
  unit: string;
  target: number;
  deficitRisk: boolean;
}

export function getMicronutrientRDIs(sex: Sex): MicroRdiItem[] {
  return [
    { key: 'iron', label: 'Hierro', unit: 'mg', target: sex === 'female' ? 18 : 8, deficitRisk: true },
    { key: 'calcium', label: 'Calcio', unit: 'mg', target: 1000, deficitRisk: true },
    { key: 'magnesium', label: 'Magnesio', unit: 'mg', target: sex === 'female' ? 310 : 400, deficitRisk: true },
    { key: 'zinc', label: 'Zinc', unit: 'mg', target: sex === 'female' ? 8 : 11, deficitRisk: true },
    { key: 'vitD', label: 'Vitamina D', unit: 'µg', target: 15, deficitRisk: true },
    { key: 'vitC', label: 'Vitamina C', unit: 'mg', target: sex === 'female' ? 75 : 90, deficitRisk: false },
    { key: 'potassium', label: 'Potasio', unit: 'mg', target: sex === 'female' ? 2600 : 3400, deficitRisk: false },
    { key: 'sodium', label: 'Sodio', unit: 'mg', target: 2000, deficitRisk: false }
  ];
}

