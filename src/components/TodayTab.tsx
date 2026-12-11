import React from 'react';
import {
  Activity,
  AlertTriangle,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Flame,
  Minus,
  Plus,
  Scale,
  TrendingDown,
  TrendingUp
} from 'lucide-react';
import type { ActiveTrainingPlan, DailyLog, StravaActivity, UserProfile } from '../types';
import {
  analyzeWeightTrend,
  calculateCycledTargets,
  getHydrationStatus,
  sumDailyMeals
} from '../lib/nutrition';
import { formatWorkoutWithPaces, getScheduledWorkoutForDate } from '../lib/plans';
import { analyzeActivity, analyzeWeeklyLoad, formatDuration } from '../lib/running';

interface TodayTabProps {
  selectedDate: string;
  onChangeDate: (nextDate: string) => void;
  profile: UserProfile;
  dailyLog: DailyLog;
  dailyLogs: Record<string, DailyLog>;
  activities: StravaActivity[];
  activePlan: ActiveTrainingPlan | null;
  onQuickWater: (deltaMl: number) => void;
  onSetClearUrine: (count: number) => void;
  onSetWeight: (weightKg: number) => void;
  onUpdateCheckin: (patch: Partial<DailyLog>) => void;
  onTogglePlanWorkout: (workoutKey: string) => void;
  onInspectActivity: (activity: StravaActivity) => void;
  onNavigateTab: (tab: 'running' | 'nutrition' | 'strength' | 'profile') => void;
  onOpenInjuries: () => void;
  onOpenRoutine: () => void;
}

function shiftDate(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function formatReadableDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  if (dateStr === todayStr) return 'Hoy';
  return dt.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
}

export const TodayTab: React.FC<TodayTabProps> = ({
  selectedDate,
  onChangeDate,
  profile,
  dailyLog,
  dailyLogs,
  activities,
  activePlan,
  onQuickWater,
  onSetClearUrine,
  onSetWeight,
  onUpdateCheckin,
  onTogglePlanWorkout,
  onInspectActivity,
  onNavigateTab,
  onOpenInjuries,
  onOpenRoutine
}) => {
  const [weightDraft, setWeightDraft] = React.useState(
    dailyLog.weightKg ? String(dailyLog.weightKg) : String(profile.weightKg)
  );

  React.useEffect(() => {
    setWeightDraft(dailyLog.weightKg ? String(dailyLog.weightKg) : String(profile.weightKg));
  }, [dailyLog.weightKg, profile.weightKg, selectedDate]);

  const dayActivities = React.useMemo(
    () => activities.filter((a) => a.start_date.slice(0, 10) === selectedDate),
    [activities, selectedDate]
  );

  const stravaDayKcal = React.useMemo(
    () => dayActivities.reduce((sum, a) => sum + analyzeActivity(a, profile).estimatedKcal, 0),
    [dayActivities, profile]
  );

  const scheduled = React.useMemo(
    () => getScheduledWorkoutForDate(activePlan, selectedDate),
    [activePlan, selectedDate]
  );

  const dayType: 'training' | 'long_run' | 'rest' = scheduled?.isLongRun
    ? 'long_run'
    : scheduled?.isTrainingDay || dayActivities.length > 0
      ? 'training'
      : 'rest';

  const targets = React.useMemo(
    () => calculateCycledTargets(profile, dayType, 3, stravaDayKcal),
    [profile, dayType, stravaDayKcal]
  );

  const consumed = React.useMemo(() => sumDailyMeals(dailyLog), [dailyLog]);
  const remaining = targets.targetKcal - consumed.kcal;
  const pct = Math.min(100, Math.round((consumed.kcal / Math.max(1, targets.targetKcal)) * 100));

  const ringRadius = 54;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - pct / 100);
  const overBudget = remaining < 0;

  const hydration = getHydrationStatus(
    dailyLog.waterMl,
    dailyLog.clearUrineCount,
    profile.waterTargetMl
  );
  const weightTrend = React.useMemo(
    () => analyzeWeightTrend(dailyLogs, profile),
    [dailyLogs, profile]
  );
  const weeklyLoad = React.useMemo(
    () => analyzeWeeklyLoad(activities, profile),
    [activities, profile]
  );

  const latestActivity = React.useMemo(() => {
    if (activities.length === 0) return null;
    return [...activities].sort((a, b) => b.start_date.localeCompare(a.start_date))[0];
  }, [activities]);

  const latestAnalysis = latestActivity ? analyzeActivity(latestActivity, profile) : null;

  const painScore = dailyLog.painScore ?? 0;
  const fatigueScore = dailyLog.fatigueScore ?? 3;

  const macroBars = [
    {
      label: 'Proteína',
      val: consumed.protein,
      target: targets.proteinG,
      color: 'bg-emerald-400',
      text: 'text-emerald-400'
    },
    {
      label: 'Carbos',
      val: consumed.carbs,
      target: targets.carbsG,
      color: 'bg-amber-400',
      text: 'text-amber-400'
    },
    {
      label: 'Grasas',
      val: consumed.fat,
      target: targets.fatG,
      color: 'bg-sky-400',
      text: 'text-sky-400'
    }
  ];

  const handleSaveWeight = () => {
    const val = parseFloat(weightDraft.replace(',', '.'));
    if (!Number.isNaN(val) && val >= 30 && val <= 250) {
      onSetWeight(Math.round(val * 10) / 10);
    }
  };

  return (
    <div className="space-y-4">
      {/* Date Navigator */}
      <div className="flex items-center justify-between rounded-2xl bg-[#131A26] px-3 py-2 border border-white/5">
        <button
          type="button"
          onClick={() => onChangeDate(shiftDate(selectedDate, -1))}
          className="p-2 rounded-xl text-slate-300 hover:bg-white/5 active:scale-95"
          aria-label="Día anterior"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="text-center">
          <p className="text-sm font-semibold capitalize text-white">
            {formatReadableDate(selectedDate)}
          </p>
          <p className="text-[11px] text-slate-400">{selectedDate}</p>
        </div>
        <button
          type="button"
          onClick={() => onChangeDate(shiftDate(selectedDate, 1))}
          className="p-2 rounded-xl text-slate-300 hover:bg-white/5 active:scale-95"
          aria-label="Día siguiente"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Pain > 3/10 Urgent Alert */}
      {painScore > 3 && (
        <button
          type="button"
          onClick={onOpenInjuries}
          className="w-full text-left flex items-start gap-2.5 rounded-2xl bg-red-500/15 border border-red-500/40 px-3.5 py-3 text-xs text-red-100"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
          <div>
            <p className="font-bold text-red-300">
              Alerta dolor {painScore}/10 {dailyLog.painArea ? `(${dailyLog.painArea})` : ''}
            </p>
            <p className="text-[11px] text-red-200 mt-0.5">
              Supera el umbral 3/10: detén la carga intensa y toca aquí para ver ejercicios preventivos.
            </p>
          </div>
        </button>
      )}

      {/* Scheduled Plan Session Today */}
      {scheduled && (
        <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CalendarCheck className="w-4 h-4 text-[#FC4C02] shrink-0" />
              <span className="text-xs font-bold text-white truncate">
                {scheduled.plan.name_es} · Sem {scheduled.weekNumber} ({scheduled.phase})
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('running')}
              className="text-[11px] font-semibold text-[#FC4C02] shrink-0"
            >
              Ver plan →
            </button>
          </div>

          {scheduled.workout && scheduled.workoutKey ? (
            <div className="rounded-2xl bg-[#0B0F17] p-3 border border-white/5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">{scheduled.workout.summary_es}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {formatWorkoutWithPaces(scheduled.workout, profile.ltPaceSecPerKm)
                      .slice(0, 3)
                      .join(' · ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onTogglePlanWorkout(scheduled.workoutKey!)}
                  className={`shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-bold ${
                    scheduled.isCompleted || dayActivities.length > 0
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-white/10 text-slate-200'
                  }`}
                >
                  {dayActivities.length > 0
                    ? '✓ Strava'
                    : scheduled.isCompleted
                      ? '✓ Hecho'
                      : 'Completar'}
                </button>
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={onOpenRoutine}
                  className="rounded-xl bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300"
                >
                  Rutina Pre/Post carrera
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              Hoy toca descanso de carrera o sesión suave de movilidad/fuerza.
            </p>
          )}
        </div>
      )}

      {/* Hero Calorie Ring Card */}
      <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 shadow-lg">
        <div className="flex items-center justify-between mb-3 gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Flame className="w-4 h-4 text-[#FC4C02] shrink-0" />
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 truncate">
              Balance Calórico
            </span>
            {targets.cyclingLabel && (
              <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300 shrink-0">
                {targets.cyclingLabel}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('nutrition')}
            className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300 active:scale-95 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Comida
          </button>
        </div>

        <div className="flex items-center gap-5">
          <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
            <svg className="w-32 h-32 -rotate-90" viewBox="0 0 128 128">
              <circle
                cx="64"
                cy="64"
                r={ringRadius}
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="10"
                fill="none"
              />
              <circle
                cx="64"
                cy="64"
                r={ringRadius}
                stroke={overBudget ? '#EF4444' : '#10B981'}
                strokeWidth="10"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-all duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className={`text-xl font-bold ${overBudget ? 'text-red-400' : 'text-white'}`}>
                {Math.abs(remaining)}
              </span>
              <span className="text-[11px] text-slate-400">
                {overBudget ? 'kcal extra' : 'kcal rest.'}
              </span>
            </div>
          </div>

          <div className="flex-1 space-y-2.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Consumidas</span>
              <span className="font-semibold text-white">{consumed.kcal} kcal</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Objetivo</span>
              <span className="font-semibold text-emerald-300">{targets.targetKcal} kcal</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Strava hoy</span>
              <span className="font-semibold text-[#FC4C02]">
                {stravaDayKcal > 0 ? `${stravaDayKcal} kcal` : '0 kcal'}
              </span>
            </div>
            <p className="text-[11px] leading-tight text-slate-400 pt-1 border-t border-white/5">
              {profile.addStravaCaloriesToTarget
                ? 'Las kcal de Strava se suman al objetivo diario.'
                : 'TDEE ya incluye entreno (kcal Strava informativas).'}
            </p>
          </div>
        </div>

        {/* Macros Bars */}
        <div className="mt-4 pt-3 border-t border-white/5 grid grid-cols-3 gap-3">
          {macroBars.map((m) => {
            const mpct = Math.min(100, Math.round((m.val / Math.max(1, m.target)) * 100));
            return (
              <div key={m.label}>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-slate-400">{m.label}</span>
                  <span className={`font-semibold ${m.text}`}>
                    {Math.round(m.val)}/{m.target}g
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div className={`h-full rounded-full ${m.color}`} style={{ width: `${mpct}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        {targets.periWorkoutTip && (
          <p className="mt-2.5 rounded-xl bg-amber-400/10 px-2.5 py-1.5 text-[11px] text-amber-200 leading-snug">
            {targets.periWorkoutTip}
          </p>
        )}

        <p className="mt-2 text-[11px] text-slate-400">
          Fibra hoy: <span className="text-slate-200 font-medium">{consumed.fiber} g</span> /{' '}
          {targets.fiberG} g · Fruta/Verdura: {targets.fruitCups}+{targets.vegCups} tazas
        </p>
      </div>

      {/* Quick Hydration & Weight Row */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-3xl bg-[#131A26] p-3.5 border border-white/5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5 text-sky-400">
                <Droplets className="w-4 h-4" />
                <span className="text-xs font-semibold">Agua</span>
              </div>
              <span className="text-[11px] text-slate-400">{hydration.pct}%</span>
            </div>
            <p className="text-lg font-bold text-white">
              {(dailyLog.waterMl / 1000).toFixed(2)} L
            </p>
            <p className="text-[11px] text-slate-400">Meta {(profile.waterTargetMl / 1000).toFixed(1)} L</p>
            <div className="mt-2 flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => onSetClearUrine(dailyLog.clearUrineCount === n ? n - 1 : n)}
                  className={`h-2.5 flex-1 rounded-full transition-colors ${
                    n <= dailyLog.clearUrineCount ? 'bg-sky-400' : 'bg-white/10'
                  }`}
                  title={`Orina clara ${n}/5`}
                />
              ))}
            </div>
            <p className="mt-1 text-[10px] text-slate-400">
              Orina clara: {dailyLog.clearUrineCount}/5
            </p>
          </div>
          <div className="mt-3 flex gap-1.5">
            <button
              type="button"
              onClick={() => onQuickWater(-250)}
              className="rounded-xl bg-white/5 px-2.5 py-1.5 text-xs text-slate-300 active:scale-95"
              aria-label="Restar 250 ml"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onQuickWater(250)}
              className="flex-1 rounded-xl bg-sky-500/20 py-1.5 text-xs font-semibold text-sky-300 active:scale-95"
            >
              +250 ml
            </button>
          </div>
        </div>

        <div className="rounded-3xl bg-[#131A26] p-3.5 border border-white/5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5 text-violet-400">
                <Scale className="w-4 h-4" />
                <span className="text-xs font-semibold">Peso</span>
              </div>
              {weightTrend.weeklyDeltaPct !== undefined && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-violet-300">
                  {weightTrend.weeklyDeltaPct <= 0 ? (
                    <TrendingDown className="w-3 h-3" />
                  ) : (
                    <TrendingUp className="w-3 h-3" />
                  )}
                  {weightTrend.weeklyDeltaPct > 0 ? '+' : ''}
                  {weightTrend.weeklyDeltaPct.toFixed(1)}%
                </span>
              )}
            </div>
            <p className="text-lg font-bold text-white">
              {dailyLog.weightKg ? `${dailyLog.weightKg.toFixed(1)} kg` : 'Sin registrar'}
            </p>
            <p className="text-[11px] text-slate-400">
              Media sem: {weightTrend.currentWeekAvg ? `${weightTrend.currentWeekAvg.toFixed(1)} kg` : '—'}
            </p>
          </div>
          <div className="mt-3 flex gap-1.5">
            <input
              type="number"
              step="0.1"
              inputMode="decimal"
              value={weightDraft}
              onChange={(e) => setWeightDraft(e.target.value)}
              className="w-16 rounded-xl bg-[#0B0F17] border border-white/10 px-2 py-1 text-xs text-white text-center"
              aria-label="Peso de hoy en kg"
            />
            <button
              type="button"
              onClick={handleSaveWeight}
              className="flex-1 rounded-xl bg-violet-500/20 py-1.5 text-xs font-semibold text-violet-300 active:scale-95"
            >
              Guardar
            </button>
          </div>
        </div>
      </div>

      {/* Quick Pain & Fatigue Check-in */}
      <div className="rounded-3xl bg-[#131A26] p-3.5 border border-white/5 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-300">Check-in rápido (Dolor / Fatiga)</span>
          <button
            type="button"
            onClick={onOpenInjuries}
            className="text-[11px] font-semibold text-amber-300"
          >
            Lesiones →
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 text-[11px]">
          <div>
            <div className="flex justify-between text-slate-400 mb-1">
              <span>Dolor</span>
              <span className={painScore > 3 ? 'text-red-400 font-bold' : 'text-emerald-300 font-bold'}>
                {painScore}/10
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="10"
              value={painScore}
              onChange={(e) => onUpdateCheckin({ painScore: Number(e.target.value) })}
              className="w-full accent-amber-400"
            />
          </div>
          <div>
            <div className="flex justify-between text-slate-400 mb-1">
              <span>Fatiga</span>
              <span className="text-sky-300 font-bold">{fatigueScore}/10</span>
            </div>
            <input
              type="range"
              min="0"
              max="10"
              value={fatigueScore}
              onChange={(e) => onUpdateCheckin({ fatigueScore: Number(e.target.value) })}
              className="w-full accent-sky-400"
            />
          </div>
        </div>
      </div>

      {/* Running Weekly Summary + Latest Run */}
      <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#FC4C02]" />
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Running (Últimos 7 días)
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('running')}
            className="text-xs font-semibold text-[#FC4C02]"
          >
            Ver entrenos →
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center rounded-2xl bg-[#0B0F17] p-3 border border-white/5">
          <div>
            <p className="text-lg font-bold text-white">{weeklyLoad.currentKm} km</p>
            <p className="text-[11px] text-slate-400">{weeklyLoad.currentRuns} carreras</p>
          </div>
          <div>
            <p className="text-lg font-bold text-white">{weeklyLoad.currentMinutes} min</p>
            <p className="text-[11px] text-slate-400">Tiempo total</p>
          </div>
          <div>
            <p className="text-lg font-bold text-[#FC4C02]">{weeklyLoad.currentLoad}</p>
            <p className="text-[11px] text-slate-400">Carga (u.a.)</p>
          </div>
        </div>

        <p
          className={`mt-2.5 text-xs rounded-xl px-3 py-2 ${
            weeklyLoad.progressionStatus === 'spike'
              ? 'bg-amber-500/15 text-amber-300'
              : 'bg-white/5 text-slate-300'
          }`}
        >
          {weeklyLoad.progressionMessage}
        </p>

        {latestActivity && latestAnalysis && (
          <button
            type="button"
            onClick={() => onInspectActivity(latestActivity)}
            className="mt-3 w-full text-left rounded-2xl bg-[#0B0F17] p-3 border border-white/5 hover:border-[#FC4C02]/40 transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">Última actividad</span>
              <span
                className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: `${latestAnalysis.zoneColor}22`,
                  color: latestAnalysis.zoneColor
                }}
              >
                {latestAnalysis.zoneId} · {latestAnalysis.sessionType}
              </span>
            </div>
            <p className="mt-1 text-sm font-semibold text-white truncate">{latestActivity.name}</p>
            <p className="mt-0.5 text-xs text-slate-400">
              {latestAnalysis.distanceKm} km · {formatDuration(latestActivity.moving_time)} ·{' '}
              {latestAnalysis.paceFormatted}
              {latestAnalysis.hrrPct !== null ? ` · ${latestAnalysis.hrrPct}% HRR` : ''}
            </p>
          </button>
        )}
      </div>
    </div>
  );
};
