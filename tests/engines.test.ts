import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeWeightTrend,
  calculateNutritionTargets
} from '../src/lib/nutrition.ts';
import {
  analyzeActivity,
  analyzeWeeklyLoad,
  calculateHRZones,
  calculatePaceZones,
  estimateLtFrom30MinTest
} from '../src/lib/running.ts';
import { DEFAULT_PROFILE } from '../src/lib/demoData.ts';
import type { DailyLog, FoodItem, StravaActivity, UserProfile } from '../src/types/index.ts';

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
  assert.ok(fastEasyAnalysis.insights.some((i) => i.includes('70 % HRR')));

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
  assert.ok(longAnalysis.insights.some((i) => i.includes('30–60 g CHO/h')));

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
});
