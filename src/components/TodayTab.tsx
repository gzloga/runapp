import React from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Flame,
  Plus,
  Scale,
  TrendingDown,
  TrendingUp,
  Minus
} from 'lucide-react';
import type { DailyLog, StravaActivity, UserProfile } from '../types';
import {
  analyzeWeightTrend,
  calculateNutritionTargets,
  getHydrationStatus,
  sumDailyMeals
} from '../lib/nutrition';
import { analyzeActivity, analyzeWeeklyLoad, formatDuration } from '../lib/running';

interface TodayTabProps {
  selectedDate: string;
  onChangeDate: (nextDate: string) => void;
  profile: UserProfile;
  dailyLog: DailyLog;
  dailyLogs: Record<string, DailyLog>;
  activities: StravaActivity[];
  onQuickWater: (deltaMl: number) => void;
  onSetClearUrine: (count: number) => void;
  onSetWeight: (weightKg: number) => void;
  onInspectActivity: (activity: StravaActivity) => void;
  onNavigateTab: (tab: 'running' | 'nutrition' | 'profile') => void;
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
  onQuickWater,
  onSetClearUrine,
  onSetWeight,
  onInspectActivity,
  onNavigateTab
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

  const targets = React.useMemo(
    () => calculateNutritionTargets(profile, stravaDayKcal),
    [profile, stravaDayKcal]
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

      {/* Hero Calorie Ring Card */}
      <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 shadow-lg">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-[#FC4C02]" />
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Balance Calórico
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('nutrition')}
            className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300 active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            Registrar comida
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
                : 'TDEE ya incluye entreno (kcal Strava solo informativas).'}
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
        <p className="mt-2.5 text-[11px] text-slate-400">
          Fibra hoy: <span className="text-slate-200 font-medium">{consumed.fiber} g</span> /{' '}
          {targets.fiberG} g · Fruta/Verdura objetivo: {targets.fruitCups}+{targets.vegCups} tazas
        </p>
      </div>

      {/* Quick Hydration & Weight Row */}
      <div className="grid grid-cols-2 gap-3">
        {/* Hydration Quick Card */}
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

        {/* Weight Quick Card */}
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
