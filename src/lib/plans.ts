import planesRaw from '../data/knowledge/planes.json';
import type { ActiveTrainingPlan, StravaActivity, UserProfile } from '../types';
import { analyzeActivity, formatPace } from './running';

export interface PlanSegment {
  kind: 'warmup' | 'run' | 'walk' | 'recovery' | 'cooldown' | 'repeat';
  duration_min?: number | null;
  distance_km?: number | null;
  intensity?: string | null;
  subtype?: string | null;
  reps?: number;
  children?: PlanSegment[];
}

export interface PlanWorkout {
  day_index: 1 | 2 | 3;
  type: string;
  summary_es: string;
  notes_es?: string | null;
  segments: PlanSegment[];
}

export interface PlanWeek {
  week: number;
  phase: string;
  notes?: string | null;
  workouts: PlanWorkout[];
}

export interface TrainingPlan {
  id: string;
  name_es: string;
  name_en: string;
  level: string;
  target_distance_km: number;
  duration_weeks: number;
  workouts_per_week: number;
  prerequisites: string[];
  description: string;
  phases: Array<{ name: string; weeks: number[] }>;
  weeks: PlanWeek[];
}

const PLANS = planesRaw as TrainingPlan[];

export function getAllPlans(): TrainingPlan[] {
  return PLANS;
}

export function getPlanById(id: string): TrainingPlan | undefined {
  return PLANS.find((p) => p.id === id);
}

export function resolveIntensityPaceLabel(intensity: string | null | undefined, ltSec: number): string {
  if (!intensity) return '';
  const lt = Math.max(160, Math.min(540, ltSec || 300));
  switch (intensity) {
    case 'E':
      return `a ritmo suave (${formatPace(lt * 1.2)}+/km)`;
    case 'S':
      return `a ritmo sostenido`;
    case 'LT':
      return `a ritmo umbral (${formatPace(lt)}/km)`;
    case 'MP':
      return `a ritmo de maratón (${formatPace(lt * 1.1)}/km)`;
    case 'HMP':
      return `a ritmo de media maratón (${formatPace(lt * 1.05)}/km)`;
    case '10km':
      return `a ritmo de 10 km (${formatPace(lt * 0.97)}/km)`;
    case '5km':
      return `a ritmo de 5 km (${formatPace(lt * 0.94)}/km)`;
    case '3km':
      return `a ritmo de 3 km (${formatPace(lt * 0.9)}/km)`;
    case '1500m':
      return `a ritmo de 1500 m (${formatPace(lt * 0.85)}/km)`;
    case '800m':
      return `a ritmo de 800 m (${formatPace(lt * 0.78)}/km)`;
    case '3km–1500m':
      return `a ritmo rápido 3K–1500m (${formatPace(lt * 0.85)}–${formatPace(lt * 0.9)}/km)`;
    case 'VO2':
      return `a ritmo fuerte VO₂ máx (${formatPace(lt * 0.9)}–${formatPace(lt * 0.94)}/km)`;
    case 'AC':
      return `a esfuerzo anaeróbico (${formatPace(lt * 0.78)}–${formatPace(lt * 0.85)}/km)`;
    case '100i':
      return `a sprint máximo`;
    default:
      return `a ritmo ${intensity}`;
  }
}

function formatSingleSegment(seg: PlanSegment, ltSec: number): string {
  if (seg.kind === 'repeat' && seg.children) {
    const inner = seg.children.map((c) => formatSingleSegment(c, ltSec)).join(' + ');
    return `${seg.reps || 1} × (${inner})`;
  }
  const kindLabels: Record<string, string> = {
    warmup: seg.subtype === 'dynamic_warmup' ? 'Calentamiento dinámico' : 'Calentamiento',
    run: seg.subtype === 'strides' ? 'Progresiones cortas' : 'Correr',
    walk: 'Caminar',
    recovery: 'Recuperación',
    cooldown: 'Enfriamiento'
  };
  const label = kindLabels[seg.kind] || seg.kind;
  const amount =
    seg.distance_km != null
      ? `${seg.distance_km} km`
      : seg.duration_min != null
        ? seg.duration_min < 1
          ? `${Math.round(seg.duration_min * 60)} s`
          : `${seg.duration_min} min`
        : '';
  const pace = resolveIntensityPaceLabel(seg.intensity, ltSec);
  return [label, amount, pace].filter(Boolean).join(' ');
}

export function formatWorkoutWithPaces(workout: PlanWorkout, ltPaceSecPerKm: number): string[] {
  if (!workout.segments || workout.segments.length === 0) {
    return [workout.summary_es];
  }
  return workout.segments.map((seg) => formatSingleSegment(seg, ltPaceSecPerKm));
}

function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export interface ScheduledWorkoutInfo {
  plan: TrainingPlan;
  weekNumber: number;
  phase: string;
  isTrainingDay: boolean;
  isLongRun: boolean;
  workout: PlanWorkout | null;
  workoutKey: string | null;
  isCompleted: boolean;
}

export function getScheduledWorkoutForDate(
  activePlan: ActiveTrainingPlan | null,
  dateStr: string
): ScheduledWorkoutInfo | null {
  if (!activePlan) return null;
  const plan = getPlanById(activePlan.planId);
  if (!plan) return null;

  const start = parseLocalDate(activePlan.startDate);
  const target = parseLocalDate(dateStr);
  const diffDays = Math.floor((target.getTime() - start.getTime()) / 86400000);
  if (diffDays < 0) {
    return {
      plan,
      weekNumber: 1,
      phase: plan.weeks[0]?.phase || 'Base',
      isTrainingDay: false,
      isLongRun: false,
      workout: null,
      workoutKey: null,
      isCompleted: false
    };
  }

  const weekNumber = Math.min(plan.duration_weeks, Math.floor(diffDays / 7) + 1);
  const weekObj = plan.weeks[weekNumber - 1];
  const weekday = target.getDay(); // 0..6
  const slotIdx = activePlan.trainingWeekdays.indexOf(weekday);

  if (slotIdx === -1 || !weekObj) {
    return {
      plan,
      weekNumber,
      phase: weekObj?.phase || 'Base',
      isTrainingDay: false,
      isLongRun: false,
      workout: null,
      workoutKey: null,
      isCompleted: false
    };
  }

  const dayIndex = (slotIdx + 1) as 1 | 2 | 3;
  const workout = weekObj.workouts.find((w) => w.day_index === dayIndex) || weekObj.workouts[slotIdx] || null;
  const workoutKey = workout ? `w${weekNumber}-d${workout.day_index}` : null;
  const isCompleted = workoutKey ? activePlan.completedKeys.includes(workoutKey) : false;
  const isLongRun = Boolean(workout && (workout.type === 'long_run' || workout.day_index === 3));

  return {
    plan,
    weekNumber,
    phase: weekObj.phase,
    isTrainingDay: Boolean(workout),
    isLongRun,
    workout,
    workoutKey,
    isCompleted
  };
}

export interface MatchedPlanWorkout {
  workout: PlanWorkout;
  workoutKey: string;
  status: 'completed_strava' | 'completed_manual' | 'pending';
  matchedActivity?: StravaActivity;
}

export function matchStravaToPlanWeek(
  activePlan: ActiveTrainingPlan,
  weekNumber: number,
  activities: StravaActivity[],
  profile: UserProfile
): MatchedPlanWorkout[] {
  const plan = getPlanById(activePlan.planId);
  const weekObj = plan?.weeks[weekNumber - 1];
  if (!plan || !weekObj) return [];

  const startMs = parseLocalDate(activePlan.startDate).getTime() + (weekNumber - 1) * 7 * 86400000;
  const endMs = startMs + 7 * 86400000;

  const weekRuns = activities
    .filter((a) => {
      const t = new Date(a.start_date).getTime();
      return t >= startMs && t < endMs;
    })
    .map((a) => ({ activity: a, analysis: analyzeActivity(a, profile) }))
    .sort((a, b) => a.activity.start_date.localeCompare(b.activity.start_date));

  const usedIds = new Set<number>();

  // Assign long run first (longest distance in the week)
  const longWorkout = weekObj.workouts.find((w) => w.type === 'long_run' || w.day_index === 3);
  const byWorkout = new Map<number, StravaActivity>();

  if (longWorkout && weekRuns.length > 0) {
    const longest = [...weekRuns].sort((a, b) => b.analysis.distanceKm - a.analysis.distanceKm)[0];
    if (longest) {
      byWorkout.set(longWorkout.day_index, longest.activity);
      usedIds.add(longest.activity.id);
    }
  }

  for (const w of weekObj.workouts) {
    if (byWorkout.has(w.day_index)) continue;
    const candidate = weekRuns.find((r) => !usedIds.has(r.activity.id));
    if (candidate) {
      byWorkout.set(w.day_index, candidate.activity);
      usedIds.add(candidate.activity.id);
    }
  }

  return weekObj.workouts.map((w) => {
    const key = `w${weekNumber}-d${w.day_index}`;
    const matched = byWorkout.get(w.day_index);
    const manualDone = activePlan.completedKeys.includes(key);
    return {
      workout: w,
      workoutKey: key,
      status: matched ? 'completed_strava' : manualDone ? 'completed_manual' : 'pending',
      matchedActivity: matched
    };
  });
}
