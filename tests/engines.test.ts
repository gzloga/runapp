import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeWeightTrend,
  calculateCycledTargets,
  calculateNutritionTargets,
  getMicronutrientRDIs,
  sumDailyMicros
} from '../src/lib/nutrition.ts';
import {
  analyzeActivity,
  analyzeWeeklyLoad,
  buildRunningProgressStats,
  calculateHRZones,
  calculatePaceZones,
  estimateLtFrom30MinTest
} from '../src/lib/running.ts';
import {
  formatWorkoutWithPaces,
  getAllPlans,
  getScheduledWorkoutForDate,
  matchStravaToPlanWeek
} from '../src/lib/plans.ts';
import {
  buildAdaptiveWeekSchedule,
  buildWeekdayAssignment,
  getAdaptiveDayPlan,
  inferRunnerFitnessFromStrava,
  recommendPlanAndFrequency
} from '../src/lib/adaptivePlan.ts';
import { DEFAULT_PROFILE } from '../src/lib/demoData.ts';
import type { ActiveTrainingPlan, DailyLog, FoodItem, StravaActivity, UserProfile } from '../src/types/index.ts';

function assertClose(actual: number, expected: number, tolerance: number, label: string) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}: expected ${expected} ± ${tolerance}, got ${actual}`
  );
}

test('Nutrition engine matches the 4 book avatars (calorias_y_objetivos + macronutrientes)', () => {
  // 1. Fat Freddie
  const freddie: UserProfile = {
    ...DEFAULT_PROFILE,
    sex: 'male',
    age: 31,
    heightCm: 179,
    weightKg: 81.6,
    activityLevel: 'mostly_sedentary',
    goal: 'fat_loss',
    weeklyLossRatePct: 0.75,
    fatPercent: 20,
    useHeightProteinRule: false
  };
  const freddieRes = calculateNutritionTargets(freddie);
  assertClose(freddieRes.tdee, 2522, 10, 'Fat Freddie metric TDEE');
  assertClose(freddieRes.targetKcal, 1849, 10, 'Fat Freddie metric targetKcal');
  assertClose(freddieRes.proteinG, 180, 5, 'Fat Freddie protein');
  assertClose(freddieRes.fatG, 40, 5, 'Fat Freddie fat');
  assertClose(freddieRes.carbsG, 190, 5, 'Fat Freddie carbs');

  // 2. Shredded Sam
  const sam: UserProfile = {
    ...DEFAULT_PROFILE,
    sex: 'male',
    age: 37,
    heightCm: 185,
    weightKg: 79.4,
    activityLevel: 'lightly_active',
    goal: 'muscle_gain',
    experienceLevel: 'intermediate',
    fatPercent: 30,
    useHeightProteinRule: false
  };
  const samRes = calculateNutritionTargets(sam);
  assertClose(samRes.tdee, 2832, 10, 'Shredded Sam metric TDEE');
  assertClose(samRes.targetKcal, 3094, 10, 'Shredded Sam metric targetKcal');
  assertClose(samRes.proteinG, 175, 5, 'Shredded Sam protein');
  assertClose(samRes.fatG, 105, 5, 'Shredded Sam fat');
  assertClose(samRes.carbsG, 365, 5, 'Shredded Sam carbs');

  // 3. Thicc Thelma (obesity height-based protein rule)
  const thelma: UserProfile = {
    ...DEFAULT_PROFILE,
    sex: 'female',
    age: 44,
    heightCm: 164,
    weightKg: 86.2,
    activityLevel: 'mostly_sedentary',
    goal: 'fat_loss',
    weeklyLossRatePct: 0.75,
    fatPercent: 25,
    useHeightProteinRule: true
  };
  const thelmaRes = calculateNutritionTargets(thelma);
  assertClose(thelmaRes.tdee, 2109, 15, 'Thicc Thelma TDEE');
  assertClose(thelmaRes.targetKcal, 1397, 15, 'Thicc Thelma targetKcal');
  assertClose(thelmaRes.proteinG, 135, 5, 'Thicc Thelma height-rule protein');
  assertClose(thelmaRes.fatG, 45, 5, 'Thicc Thelma fat (respects 0.5 g/kg min)');
  assertClose(thelmaRes.carbsG, 115, 5, 'Thicc Thelma carbs');

  // 4. Noobie Natalie
  const natalie: UserProfile = {
    ...DEFAULT_PROFILE,
    sex: 'female',
    age: 21,
    heightCm: 173,
    weightKg: 61.2,
    activityLevel: 'lightly_active',
    goal: 'body_recomposition',
    fatPercent: 20,
    useHeightProteinRule: false
  };
  const natalieRes = calculateNutritionTargets(natalie);
  assertClose(natalieRes.tdee, 2254, 10, 'Noobie Natalie TDEE');
  assertClose(natalieRes.targetKcal, 2254, 10, 'Noobie Natalie targetKcal');
  assertClose(natalieRes.proteinG, 135, 5, 'Noobie Natalie protein');
  assertClose(natalieRes.fatG, 50, 5, 'Noobie Natalie fat');
  assertClose(natalieRes.carbsG, 315, 5, 'Noobie Natalie carbs');
});

test('Weight trend analysis computes weekly averages and fat_loss guidance', () => {
  const profile: UserProfile = { ...DEFAULT_PROFILE, goal: 'fat_loss', weightKg: 80 };
  const logs: Record<string, DailyLog> = {
    '2026-11-30': { date: '2026-11-30', meals: [], waterMl: 2000, clearUrineCount: 4, weightKg: 80.2 },
    '2026-12-01': { date: '2026-12-01', meals: [], waterMl: 2000, clearUrineCount: 4, weightKg: 80.0 },
    '2026-12-07': { date: '2026-12-07', meals: [], waterMl: 2200, clearUrineCount: 5, weightKg: 79.6 },
    '2026-12-08': { date: '2026-12-08', meals: [], waterMl: 2200, clearUrineCount: 5, weightKg: 79.6 }
  };
  const trend = analyzeWeightTrend(logs, profile);
  assert.equal(trend.previousWeekAvg, 80.1);
  assert.equal(trend.currentWeekAvg, 79.6);
  assert.equal(trend.status, 'on_track');
});

test('Running engine calculates HRR zones, LT pace zones, activity coaching, and weekly load alerts', () => {
  const hr = calculateHRZones(32, 54);
  assert.equal(hr.mhr, 188);
  assert.equal(hr.hrr, 134);
  assert.equal(hr.zones.length, 5);
  // 70% HRR = 134 * 0.7 + 54 = 148 ppm
  assertClose(hr.zones[1].maxBpm, 148, 1, 'Z2 upper bound');

  const ltSec = estimateLtFrom30MinTest(6.0); // 5:00/km = 300s
  assert.equal(ltSec, 300);
  const paces = calculatePaceZones(ltSec);
  assert.equal(paces[0].id, 'E');
  assert.equal(paces[0].minSecPerKm, 360); // 6:00/km (+20%)

  const profile: UserProfile = { ...DEFAULT_PROFILE, age: 32, rhr: 54, ltPaceSecPerKm: 300 };

  // Easy run pushed too hard (>70% HRR)
  const fastEasy: StravaActivity = {
    id: 1,
    name: 'Rodaje suave matinal',
    type: 'Run',
    start_date: '2026-12-10T08:00:00Z',
    distance: 8000,
    moving_time: 2640, // 44 min
    elapsed_time: 2640,
    total_elevation_gain: 30,
    average_speed: 8000 / 2640,
    average_heartrate: 162, // (162-54)/134 = 81% HRR
    source: 'strava'
  };
  const fastEasyAnalysis = analyzeActivity(fastEasy, profile);
  assert.ok(fastEasyAnalysis.hrrPct && fastEasyAnalysis.hrrPct > 70);
  assert.ok(fastEasyAnalysis.insights.some((i) => i.includes('70 %')));

  // Long run > 90 min triggers fueling guidance
  const longRun: StravaActivity = {
    id: 2,
    name: 'Tirada larga domingo',
    type: 'Run',
    start_date: '2026-12-09T08:00:00Z',
    distance: 18000,
    moving_time: 5880, // 98 min
    elapsed_time: 5900,
    total_elevation_gain: 120,
    average_speed: 18000 / 5880,
    average_heartrate: 142,
    source: 'strava'
  };
  const longAnalysis = analyzeActivity(longRun, profile);
  assert.equal(longAnalysis.sessionType, 'Tirada larga');
  assert.ok(longAnalysis.insights.some((i) => i.includes('30–60 g de carbohidratos/h')));

  // Weekly load spike check (>15%)
  const ref = new Date('2026-12-11T12:00:00Z');
  const prevWeekRun: StravaActivity = {
    ...longRun,
    id: 3,
    start_date: '2026-12-01T08:00:00Z',
    moving_time: 2400, // 40 min easy -> load 80
    distance: 7000
  };
  const weekly = analyzeWeeklyLoad([fastEasy, longRun, prevWeekRun], profile, ref);
  assert.equal(weekly.progressionStatus, 'spike');
});

test('Generated foods.json contains >250 clean items with expected nutrition values', () => {
  const foodsPath = path.resolve(import.meta.dirname, '../src/data/foods.json');
  const foods = JSON.parse(fs.readFileSync(foodsPath, 'utf-8')) as FoodItem[];
  assert.ok(foods.length >= 250, `Expected >=250 foods, got ${foods.length}`);

  const arroz = foods.find((f) => f.name === 'Arroz blanco');
  assert.ok(arroz, 'Arroz blanco should exist');
  assert.equal(arroz.kcal, 381);
  assert.equal(arroz.carbs, 86);

  const platano = foods.find((f) => f.name === 'Plátano');
  assert.ok(platano, 'Plátano should exist');
  assert.equal(platano.kcal, 94);
  assert.equal(platano.fiber, 3.4);
  assert.ok(platano.micros && platano.micros.potassium > 300, 'Plátano should have potassium micros');
});

test('Carb cycling preserves weekly calorie average within <=20% fluctuation and computes micros', () => {
  const cyclingProfile: UserProfile = {
    ...DEFAULT_PROFILE,
    carbCycling: { enabled: true, trainingDayBoostPct: 12, restDayDropPct: 10 }
  };
  const train = calculateCycledTargets(cyclingProfile, 'training', 3);
  const rest = calculateCycledTargets(cyclingProfile, 'rest', 3);

  assert.ok(train.targetKcal > rest.targetKcal);
  assert.ok(train.carbsG > rest.carbsG);
  assert.equal(train.proteinG, rest.proteinG);

  const weeklyAvg = (train.trainingDayKcal * 3 + rest.restDayKcal * 4) / 7;
  assertClose(weeklyAvg, train.baseTargetKcal, 5, 'Weekly carb cycling average');

  const sampleLog: DailyLog = {
    date: '2026-12-11',
    meals: [
      {
        id: 'm1',
        category: 'comida',
        name: 'Test',
        kcal: 300,
        protein: 20,
        carbs: 40,
        fat: 5,
        fiber: 4,
        micros: { iron: 4.5, calcium: 200, magnesium: 90, zinc: 2.5, sodium: 300, potassium: 600, vitC: 30, vitD: 2 },
        createdAt: '2026-12-11T12:00:00Z'
      }
    ],
    waterMl: 1000,
    clearUrineCount: 2
  };
  const micros = sumDailyMicros(sampleLog);
  assert.equal(micros.iron, 4.5);
  assert.equal(getMicronutrientRDIs('female')[0].target, 18);
});

test('Running plans, 3km-1500m range paces, Strava matching, and progress stats work cleanly', () => {
  const plans = getAllPlans();
  assert.equal(plans.length, 7);

  // Verify 3km-1500m range resolves cleanly in advanced_10k
  const adv10k = plans.find((p) => p.id === 'advanced_10k')!;
  const allFormatted = adv10k.weeks
    .flatMap((w) => w.workouts)
    .flatMap((wo) => formatWorkoutWithPaces(wo, 270));
  assert.ok(allFormatted.some((line) => line.includes('3K–1500m') || line.includes('/km')));

  const active: ActiveTrainingPlan = {
    planId: 'beginner_10k',
    startDate: '2026-12-07', // Monday
    trainingWeekdays: [2, 4, 0], // Tue, Thu, Sun
    completedKeys: []
  };

  const tuesday = getScheduledWorkoutForDate(active, '2026-12-08');
  assert.ok(tuesday?.isTrainingDay);
  assert.equal(tuesday?.weekNumber, 1);
  assert.equal(tuesday?.workout?.day_index, 1);

  const monday = getScheduledWorkoutForDate(active, '2026-12-07');
  assert.equal(monday?.isTrainingDay, false);

  const runAct: StravaActivity = {
    id: 99,
    name: 'Tirada larga',
    type: 'Run',
    start_date: '2026-12-13T09:00:00Z',
    distance: 10000,
    moving_time: 3300,
    elapsed_time: 3300,
    total_elevation_gain: 50,
    average_speed: 10000 / 3300,
    average_heartrate: 145,
    source: 'strava'
  };
  const matches = matchStravaToPlanWeek(active, 1, [runAct], DEFAULT_PROFILE);
  assert.ok(matches.some((m) => m.status === 'completed_strava'));

  const stats = buildRunningProgressStats([runAct], DEFAULT_PROFILE, 6, new Date('2026-12-14T00:00:00Z'));
  assert.equal(stats.weeklyBars.length, 6);
  assert.equal(stats.efficiencySeries.length, 1);
  assert.ok(stats.totalMinutes > 0);
});

test('Adaptive Strava inference, goal recommendation, and 7-day running+strength+mobility schedule', () => {
  const ref = new Date('2026-12-14T12:00:00Z');

  // 1. Starter runner (<11 km/wk)
  const starterActs: StravaActivity[] = [
    {
      id: 101,
      name: 'Rodaje suave',
      type: 'Run',
      start_date: '2026-12-12T08:00:00Z',
      distance: 3200,
      moving_time: 1200,
      elapsed_time: 1200,
      total_elevation_gain: 15,
      average_speed: 3200 / 1200,
      average_heartrate: 162, // pushed >70% HRR
      source: 'strava'
    },
    {
      id: 102,
      name: 'Carrera suave 2',
      type: 'Run',
      start_date: '2026-12-09T08:00:00Z',
      distance: 3500,
      moving_time: 1300,
      elapsed_time: 1300,
      total_elevation_gain: 20,
      average_speed: 3500 / 1300,
      average_heartrate: 160,
      source: 'strava'
    }
  ];
  const starterInf = inferRunnerFitnessFromStrava(starterActs, DEFAULT_PROFILE, ref);
  assert.equal(starterInf.level, 'starter');
  assert.equal(starterInf.meetsMinimumBase, false);
  assert.ok(starterInf.easyRunsTooHardPct >= 50);

  const maraRecForStarter = recommendPlanAndFrequency('marathon', starterInf);
  assert.equal(maraRecForStarter.recommendedPlanId, 'beginner_marathon');
  assert.ok(maraRecForStarter.readinessWarning !== null);

  // 2. Intermediate runner (25-35 km/wk, longest 12 km)
  const interActs: StravaActivity[] = [0, 2, 5, 7, 9, 12].map((daysAgo, i) => ({
    id: 200 + i,
    name: i === 2 ? 'Tirada 12k' : 'Rodaje',
    type: 'Run',
    start_date: new Date(ref.getTime() - daysAgo * 86400000).toISOString(),
    distance: i === 2 ? 12000 : 8000,
    moving_time: i === 2 ? 4000 : 2500,
    elapsed_time: i === 2 ? 4000 : 2500,
    total_elevation_gain: 40,
    average_speed: i === 2 ? 12000 / 4000 : 8000 / 2500,
    average_heartrate: 145,
    average_cadence: 80, // 160 spm -> low cadence tip
    source: 'strava'
  }));
  const interInf = inferRunnerFitnessFromStrava(interActs, DEFAULT_PROFILE, ref);
  assert.equal(interInf.level, 'intermediate');
  assert.ok(interInf.avgCadenceSpm && interInf.avgCadenceSpm < 166);

  const rec10k = recommendPlanAndFrequency('10k', interInf);
  assert.equal(rec10k.recommendedPlanId, 'advanced_10k');
  assert.equal(rec10k.recommendedDaysPerWeek, 4);

  // 3. Build 5-day schedule and verify key spacing, 50%/33% caps, 2 strength sessions & pain adaptation
  const assignment = buildWeekdayAssignment(5, 0); // Sunday long run
  assert.deepEqual(assignment.trainingWeekdays, [2, 4, 0]);
  assert.equal(assignment.extraRunWeekdays.length, 2);
  assert.deepEqual(assignment.strengthWeekdays, [2, 4]);

  const plan: ActiveTrainingPlan = {
    planId: 'beginner_half_marathon',
    goalDistance: 'half_marathon',
    startDate: '2026-12-07',
    daysPerWeek: 5,
    longRunWeekday: 0,
    trainingWeekdays: assignment.trainingWeekdays,
    extraRunWeekdays: assignment.extraRunWeekdays,
    strengthWeekdays: assignment.strengthWeekdays,
    inferredLevel: 'intermediate',
    completedKeys: []
  };

  const schedule = buildAdaptiveWeekSchedule(plan, 1, DEFAULT_PROFILE, interActs, 'rodilla');
  assert.equal(schedule.length, 7);
  const runDays = schedule.filter((d) => d.role !== 'rest');
  assert.equal(runDays.length, 5);
  const strengthDays = schedule.filter((d) => d.hasStrength);
  assert.equal(strengthDays.length, 2);
  for (const sd of strengthDays) {
    assert.equal(sd.strengthExercises.length, 4);
    assert.ok(sd.preRunExercises.length >= 5);
    assert.ok(sd.postRunExercises.length === 3);
  }
  // Verify knee pain adaptation pulled patellofemoral exercise (hip_hike or standing_hip_rotation)
  const firstStrengthIds = strengthDays[0].strengthExercises.map((e) => e.id);
  assert.ok(
    firstStrengthIds.includes('hip_hike') || firstStrengthIds.includes('standing_hip_rotation')
  );

  // Verify every day has objective, whyThisWay, keyCue, and strength days explain adaptation
  for (const day of schedule) {
    assert.ok(day.explanation.objective.length > 15, `${day.weekdayLabel} objective`);
    assert.ok(day.explanation.whyThisWay.length > 25, `${day.weekdayLabel} whyThisWay`);
    assert.ok(day.explanation.keyCue.length > 10, `${day.weekdayLabel} keyCue`);
    if (day.hasStrength) {
      assert.ok(
        day.explanation.strengthWhy?.includes('rodilla'),
        'Strength explanation mentions knee pain adaptation'
      );
    }
  }

  // Verify getAdaptiveDayPlan for Tuesday 2026-12-08 (key + strength day)
  const tues = getAdaptiveDayPlan(plan, '2026-12-08', DEFAULT_PROFILE, interActs, 'rodilla');
  assert.ok(tues);
  assert.equal(tues.day.role, 'key_run');
  assert.equal(tues.day.hasStrength, true);
  assert.ok(tues.day.explanation.routineWhy);
});
