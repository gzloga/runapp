import React from 'react';
import {
  Activity,
  AlertTriangle,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Dumbbell,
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
import { getAdaptiveDayPlan } from '../lib/adaptivePlan';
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
  onOpenExercise: (exerciseId: string) => void;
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
  onOpenRoutine,
  onOpenExercise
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

  const adaptiveToday = React.useMemo(
    () => getAdaptiveDayPlan(activePlan, selectedDate, profile, activities, dailyLog.painArea),
    [activePlan, selectedDate, profile, activities, dailyLog.painArea]
  );

  const dayType: 'training' | 'long_run' | 'rest' =
    adaptiveToday?.day.role === 'long_run'
      ? 'long_run'
      : adaptiveToday?.day.role === 'key_run' ||
          adaptiveToday?.day.role === 'extra_easy' ||
          dayActivities.length > 0
        ? 'training'
        : 'rest';

  const targets = React.useMemo(
    () =>
      calculateCycledTargets(
        profile,
        dayType,
        activePlan?.daysPerWeek || 3,
        stravaDayKcal
      ),
    [profile, dayType, activePlan?.daysPerWeek, stravaDayKcal]
  );

  const consumed = React.useMemo(() => sumDailyMeals(dailyLog), [dailyLog]);
  const remaining = targets.targetKcal - consumed.kcal;
  const pct = Math.min(100, Math.round((consumed.kcal / Math.max(1, targets.targetKcal)) * 100));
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
      color: 'bg-ok',
      text: 'text-ok'
    },
    {
      label: 'Carbos',
      val: consumed.carbs,
      target: targets.carbsG,
      color: 'bg-warn',
      text: 'text-warn'
    },
    {
      label: 'Grasas',
      val: consumed.fat,
      target: targets.fatG,
      color: 'bg-info',
      text: 'text-info'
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
      <div className="flex items-center justify-between rounded-2xl bg-paper-2 px-3 py-2 border border-rule">
        <button
          type="button"
          onClick={() => onChangeDate(shiftDate(selectedDate, -1))}
          className="p-2 rounded-xl text-ink-2 hover:text-ink hover:bg-paper-3 transition-colors"
          aria-label="Día anterior"
        >
          <ChevronLeft className="w-5 h-5" aria-hidden="true" />
        </button>
        <div className="text-center">
          <p className="text-sm font-semibold capitalize text-ink">
            {formatReadableDate(selectedDate)}
          </p>
          <p className="num text-[11px] text-muted">{selectedDate}</p>
        </div>
        <button
          type="button"
          onClick={() => onChangeDate(shiftDate(selectedDate, 1))}
          className="p-2 rounded-xl text-ink-2 hover:text-ink hover:bg-paper-3 transition-colors"
          aria-label="Día siguiente"
        >
          <ChevronRight className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Pain > 3/10 Urgent Alert */}
      {painScore > 3 && (
        <div className="flex items-start justify-between gap-3 rounded-2xl bg-danger-soft border border-danger/35 px-3.5 py-3 text-xs text-ink">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-danger" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-bold text-danger">
                Alerta dolor <span className="num">{painScore}/10</span>{' '}
                {dailyLog.painArea ? `(${dailyLog.painArea})` : ''}
              </p>
              <p className="text-[11px] text-ink-2 mt-0.5">
                Supera el umbral 3/10: detén la carga intensa y revisa la guía preventiva.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenInjuries}
            className="shrink-0 rounded-lg bg-danger text-danger-ink px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap"
          >
            Ver guía
          </button>
        </div>
      )}

      {/* Adaptive Plan Agenda Today */}
      {adaptiveToday && (
        <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CalendarCheck className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
              <h2 className="text-xs font-bold text-ink truncate">
                {adaptiveToday.planName}, semana{' '}
                <span className="num">{adaptiveToday.weekNumber}</span> ({adaptiveToday.phase})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('running')}
              className="inline-flex items-center gap-0.5 text-xs font-semibold text-accent hover:text-accent-hover whitespace-nowrap shrink-0"
            >
              Ver semana
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="rounded-xl bg-paper-3 p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-accent">{adaptiveToday.day.roleLabel}</p>
                {adaptiveToday.day.workout ? (
                  <p className="text-sm font-semibold text-ink mt-0.5">
                    {adaptiveToday.day.workout.summary_es}
                  </p>
                ) : adaptiveToday.day.role === 'extra_easy' ? (
                  <p className="text-sm font-semibold text-ink mt-0.5">
                    {adaptiveToday.day.paceLines[0]}
                  </p>
                ) : (
                  <p className="text-xs text-ink-2 mt-0.5">
                    Hoy descansas de correr: prioriza movilidad suave y descanso.
                  </p>
                )}

                {adaptiveToday.day.role !== 'rest' && adaptiveToday.day.paceLines.length > 0 && (
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted mt-1">
                    {adaptiveToday.day.paceLines.slice(0, 3).map((line, i) => (
                      <span key={i}>{line}</span>
                    ))}
                  </div>
                )}
              </div>

              {adaptiveToday.day.workoutKey && (
                <button
                  type="button"
                  disabled={
                    dayActivities.length > 0 || adaptiveToday.day.status === 'completed_strava'
                  }
                  onClick={() => onTogglePlanWorkout(adaptiveToday.day.workoutKey!)}
                  className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                    adaptiveToday.day.status === 'completed_strava' ||
                    adaptiveToday.day.status === 'completed_manual' ||
                    dayActivities.length > 0
                      ? 'bg-ok-soft text-ok disabled:opacity-100 disabled:cursor-default'
                      : 'bg-paper-2 text-ink-2 hover:text-ink'
                  }`}
                >
                  {dayActivities.length > 0 || adaptiveToday.day.status === 'completed_strava'
                    ? 'En Strava'
                    : adaptiveToday.day.status === 'completed_manual'
                      ? 'Hecho'
                      : 'Completar'}
                </button>
              )}
            </div>

            {/* Session Objective & Why */}
            <div className="pt-2.5 border-t border-rule space-y-1.5 text-xs">
              <p className="text-ink-2 leading-snug">
                <strong className="text-ok">Objetivo:</strong>{' '}
                {adaptiveToday.day.explanation.objective}
              </p>
              <details>
                <summary className="cursor-pointer text-xs font-semibold text-info">
                  ¿Por qué se hace así?
                </summary>
                <div className="mt-1.5 space-y-1 text-ink-2 leading-relaxed">
                  <p>{adaptiveToday.day.explanation.whyThisWay}</p>
                  <p className="text-warn">
                    <strong>Clave práctica:</strong> {adaptiveToday.day.explanation.keyCue}
                  </p>
                  {adaptiveToday.day.explanation.strengthWhy && (
                    <p className="text-ink-2">
                      <strong className="text-warn">Fuerza hoy:</strong>{' '}
                      {adaptiveToday.day.explanation.strengthWhy}
                    </p>
                  )}
                  {adaptiveToday.day.explanation.routineWhy && (
                    <p className="text-ink-2">
                      <strong className="text-ok">Movilidad y técnica:</strong>{' '}
                      {adaptiveToday.day.explanation.routineWhy}
                    </p>
                  )}
                </div>
              </details>
            </div>

            {/* Pre-run mobility & drills */}
            {adaptiveToday.day.preRunExercises.length > 0 && (
              <div className="pt-2.5 border-t border-rule space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-muted">
                  <span>
                    {adaptiveToday.day.role === 'rest'
                      ? 'Movilidad sugerida hoy:'
                      : 'Calentamiento y técnica antes de correr:'}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenRoutine}
                    className="inline-flex items-center gap-0.5 text-ok font-semibold whitespace-nowrap"
                  >
                    Checklist
                    <ChevronRight className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {adaptiveToday.day.preRunExercises.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => onOpenExercise(ex.id)}
                      className="rounded-lg bg-ok-soft px-2 py-1 text-[11px] font-medium text-ok whitespace-nowrap"
                    >
                      {ex.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Strength session today */}
            {adaptiveToday.day.hasStrength && adaptiveToday.day.strengthExercises.length > 0 && (
              <div className="pt-2.5 border-t border-rule space-y-1.5">
                <p className="text-[11px] font-semibold text-warn flex items-center gap-1">
                  <Dumbbell className="w-3.5 h-3.5" aria-hidden="true" /> Fuerza recomendada hoy (4
                  ejercicios):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {adaptiveToday.day.strengthExercises.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => onOpenExercise(ex.id)}
                      className="rounded-lg bg-warn-soft px-2 py-1 text-[11px] font-medium text-warn whitespace-nowrap"
                    >
                      {ex.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Hero Calorie Telemetry Ledger */}
      <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Flame className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink truncate">Balance calórico</h2>
            {targets.cyclingLabel && (
              <span className="rounded-full bg-warn-soft px-2.5 py-0.5 text-[11px] font-semibold text-warn whitespace-nowrap shrink-0">
                {targets.cyclingLabel}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('nutrition')}
            className="inline-flex items-center gap-1 rounded-xl bg-accent text-accent-ink px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition-colors hover:bg-accent-hover"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Comida
          </button>
        </div>

        {/* Ledger Primary Telemetry & Linear Budget Bar */}
        <div className="rounded-xl bg-paper-3 p-3.5 space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <p className={`num text-3xl font-bold leading-none ${overBudget ? 'text-danger' : 'text-ink'}`}>
                {Math.abs(remaining)}
              </p>
              <p className="text-xs text-muted mt-1">
                {overBudget ? 'kcal extra sobre el objetivo' : 'kcal restantes hoy'}
              </p>
            </div>
            <div className="text-right">
              <p className="num text-sm font-bold text-ink">{pct}%</p>
              <p className="text-[11px] text-muted">del objetivo</p>
            </div>
          </div>

          <div
            className="h-2.5 w-full rounded-full bg-paper overflow-hidden"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Porcentaje de calorías diarias consumidas"
          >
            <div
              className={`h-full w-full origin-left transition-transform duration-300 ease-out rounded-full ${
                overBudget ? 'bg-danger' : 'bg-ok'
              }`}
              style={{ transform: `scaleX(${Math.max(0.02, pct / 100)})` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-rule text-xs">
            <div>
              <span className="text-[11px] text-muted block">Consumidas</span>
              <span className="num font-semibold text-ink">{consumed.kcal} kcal</span>
            </div>
            <div>
              <span className="text-[11px] text-muted block">Objetivo</span>
              <span className="num font-semibold text-ok">{targets.targetKcal} kcal</span>
            </div>
            <div className="text-right">
              <span className="text-[11px] text-muted block">Strava hoy</span>
              <span className="num font-semibold text-accent">
                {stravaDayKcal > 0 ? `${stravaDayKcal} kcal` : '0 kcal'}
              </span>
            </div>
          </div>
        </div>

        <p className="text-[11px] leading-snug text-muted">
          {profile.addStravaCaloriesToTarget
            ? 'Las kcal de Strava se suman al objetivo diario.'
            : 'Tu objetivo diario ya incluye el ejercicio (Strava es informativo).'}
        </p>

        {/* Macros Bars */}
        <div className="pt-3 border-t border-rule grid grid-cols-3 gap-3">
          {macroBars.map((m) => {
            const mpct = Math.min(100, Math.round((m.val / Math.max(1, m.target)) * 100));
            return (
              <div key={m.label}>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-muted">{m.label}</span>
                  <span className={`num font-semibold ${m.text}`}>
                    {Math.round(m.val)}/{m.target}g
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-paper-3 overflow-hidden">
                  <div
                    className={`h-full w-full origin-left transition-transform duration-300 ease-out rounded-full ${m.color}`}
                    style={{ transform: `scaleX(${Math.max(0.02, mpct / 100)})` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {targets.periWorkoutTip && (
          <p className="rounded-xl bg-warn-soft px-3 py-2 text-[11px] text-warn leading-snug">
            {targets.periWorkoutTip}
          </p>
        )}

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
          <span>
            Fibra hoy: <strong className="num text-ink-2 font-medium">{consumed.fiber} g</strong> /{' '}
            <span className="num">{targets.fiberG} g</span>
          </span>
          <span>
            Fruta y verdura:{' '}
            <span className="num text-ink-2">
              {targets.fruitCups}+{targets.vegCups} tazas
            </span>
          </span>
        </div>
      </section>

      {/* Quick Hydration & Weight Row */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-paper-2 p-3.5 border border-rule flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5 text-info">
                <Droplets className="w-4 h-4" aria-hidden="true" />
                <span className="text-xs font-semibold">Agua</span>
              </div>
              <span className="num text-[11px] text-muted">{hydration.pct}%</span>
            </div>
            <p className="num text-lg font-bold text-ink">
              {(dailyLog.waterMl / 1000).toFixed(2)} L
            </p>
            <p className="text-[11px] text-muted">
              Meta <span className="num">{(profile.waterTargetMl / 1000).toFixed(1)} L</span>
            </p>
            <div className="mt-2.5 flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => onSetClearUrine(dailyLog.clearUrineCount === n ? n - 1 : n)}
                  aria-label={`Orina clara ${n} de 5`}
                  className={`h-2.5 flex-1 rounded-full transition-colors ${
                    n <= dailyLog.clearUrineCount ? 'bg-info' : 'bg-paper-3'
                  }`}
                  title={`Orina clara ${n}/5`}
                />
              ))}
            </div>
            <p className="mt-1 text-[11px] text-muted">
              Orina clara: <span className="num">{dailyLog.clearUrineCount}/5</span>
            </p>
          </div>
          <div className="mt-3 flex gap-1.5">
            <button
              type="button"
              onClick={() => onQuickWater(-250)}
              className="rounded-xl bg-paper-3 px-2.5 py-1.5 text-xs text-ink-2 hover:text-ink transition-colors"
              aria-label="Restar 250 ml"
            >
              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onQuickWater(250)}
              className="num flex-1 rounded-xl bg-info-soft py-1.5 text-xs font-semibold text-info whitespace-nowrap transition-colors"
            >
              +250 ml
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-paper-2 p-3.5 border border-rule flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5 text-plum">
                <Scale className="w-4 h-4" aria-hidden="true" />
                <span className="text-xs font-semibold">Peso</span>
              </div>
              {weightTrend.weeklyDeltaPct !== undefined && (
                <span className="num inline-flex items-center gap-0.5 text-[11px] font-medium text-plum">
                  {weightTrend.weeklyDeltaPct <= 0 ? (
                    <TrendingDown className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <TrendingUp className="w-3 h-3" aria-hidden="true" />
                  )}
                  {weightTrend.weeklyDeltaPct > 0 ? '+' : ''}
                  {weightTrend.weeklyDeltaPct.toFixed(1)}%
                </span>
              )}
            </div>
            <p className="text-lg font-bold text-ink">
              {dailyLog.weightKg ? (
                <span className="num">{dailyLog.weightKg.toFixed(1)} kg</span>
              ) : (
                <span className="text-sm font-semibold text-muted">Sin registrar</span>
              )}
            </p>
            <p className="text-[11px] text-muted">
              Media semanal:{' '}
              {weightTrend.currentWeekAvg ? (
                <span className="num">{weightTrend.currentWeekAvg.toFixed(1)} kg</span>
              ) : (
                'Sin datos'
              )}
            </p>
          </div>
          <div className="mt-3 flex gap-1.5">
            <input
              type="number"
              step="0.1"
              inputMode="decimal"
              value={weightDraft}
              onChange={(e) => setWeightDraft(e.target.value)}
              className="num w-16 rounded-xl bg-paper-3 border border-rule-strong px-2 py-1 text-xs text-ink text-center"
              aria-label="Peso de hoy en kg"
            />
            <button
              type="button"
              onClick={handleSaveWeight}
              className="flex-1 rounded-xl bg-plum-soft py-1.5 text-xs font-semibold text-plum whitespace-nowrap transition-colors"
            >
              Guardar
            </button>
          </div>
        </div>
      </div>

      {/* Quick Pain & Fatigue Check-in */}
      <section className="rounded-2xl bg-paper-2 p-3.5 border border-rule space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <h2 className="font-semibold text-ink-2">Check-in rápido (Dolor y fatiga)</h2>
          <button
            type="button"
            onClick={onOpenInjuries}
            className="inline-flex items-center gap-0.5 text-xs font-semibold text-warn whitespace-nowrap"
          >
            Lesiones
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <div className="flex justify-between text-muted mb-1">
              <span>Dolor</span>
              <span className={`num font-bold ${painScore > 3 ? 'text-danger' : 'text-ok'}`}>
                {painScore}/10
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="10"
              value={painScore}
              onChange={(e) => onUpdateCheckin({ painScore: Number(e.target.value) })}
              aria-label="Nivel de dolor"
              className="w-full accent-warn"
            />
          </div>
          <div>
            <div className="flex justify-between text-muted mb-1">
              <span>Fatiga</span>
              <span className="num text-info font-bold">{fatigueScore}/10</span>
            </div>
            <input
              type="range"
              min="0"
              max="10"
              value={fatigueScore}
              onChange={(e) => onUpdateCheckin({ fatigueScore: Number(e.target.value) })}
              aria-label="Nivel de fatiga"
              className="w-full accent-info"
            />
          </div>
        </div>
      </section>

      {/* Running Weekly Summary + Latest Run */}
      <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-accent" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink">Running (últimos 7 días)</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('running')}
            className="inline-flex items-center gap-0.5 text-xs font-semibold text-accent whitespace-nowrap"
          >
            Ver entrenos
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center rounded-xl bg-paper-3 p-3">
          <div>
            <p className="num text-lg font-bold text-ink">{weeklyLoad.currentKm} km</p>
            <p className="text-[11px] text-muted">{weeklyLoad.currentRuns} carreras</p>
          </div>
          <div>
            <p className="num text-lg font-bold text-ink">{weeklyLoad.currentMinutes} min</p>
            <p className="text-[11px] text-muted">Tiempo total</p>
          </div>
          <div>
            <p className="num text-lg font-bold text-accent">{weeklyLoad.currentLoad}</p>
            <p className="text-[11px] text-muted">Puntos carga</p>
          </div>
        </div>

        <p
          className={`text-xs rounded-xl px-3 py-2 ${
            weeklyLoad.progressionStatus === 'spike'
              ? 'bg-warn-soft text-warn'
              : 'bg-paper-3 text-ink-2'
          }`}
        >
          {weeklyLoad.progressionMessage}
        </p>

        {latestActivity && latestAnalysis && (
          <div className="rounded-xl bg-paper-3 p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted">Última actividad</span>
              <span
                className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-paper-2 whitespace-nowrap"
                style={{ color: latestAnalysis.zoneColor }}
              >
                {latestAnalysis.zoneShortLabel} ({latestAnalysis.sessionType})
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink truncate">{latestActivity.name}</p>
                <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
                  <span className="num">{latestAnalysis.distanceKm} km</span>
                  <span className="num">{formatDuration(latestActivity.moving_time)}</span>
                  <span className="num">{latestAnalysis.paceFormatted}</span>
                  {latestAnalysis.hrrPct !== null && (
                    <span className="num">{latestAnalysis.hrrPct}% esfuerzo cardiaco</span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onInspectActivity(latestActivity)}
                className="shrink-0 rounded-lg bg-paper-2 px-2.5 py-1.5 text-xs font-semibold text-accent whitespace-nowrap hover:text-accent-hover transition-colors"
              >
                Detalle
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
