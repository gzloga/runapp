import React from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Heart,
  Mountain,
  Plus,
  RefreshCw,
  Sparkles,
  Timer,
  X,
  Zap
} from 'lucide-react';
import type {
  ActiveTrainingPlan,
  RaceGoalDistance,
  StravaActivity,
  StravaConfig,
  UserProfile
} from '../types';
import {
  analyzeActivity,
  analyzeWeeklyLoad,
  buildRunningProgressStats,
  formatDuration,
  formatPace
} from '../lib/running';
import { getAllPlans, getPlanById } from '../lib/plans';
import {
  buildAdaptiveWeekSchedule,
  buildWeekdayAssignment,
  explainScheduledSession,
  inferRunnerFitnessFromStrava,
  recommendPlanAndFrequency
} from '../lib/adaptivePlan';

interface RunningTabProps {
  profile: UserProfile;
  strava: StravaConfig;
  activities: StravaActivity[];
  activePlan: ActiveTrainingPlan | null;
  painArea?: string;
  syncing: boolean;
  syncError: string | null;
  onSyncStrava: () => void;
  onConnectOAuth: () => void;
  onAddManualActivity: (activity: StravaActivity) => void;
  onSetActivePlan: (plan: ActiveTrainingPlan | null) => void;
  onTogglePlanWorkout: (workoutKey: string) => void;
  onOpenExercise: (exerciseId: string) => void;
  onApplyEstimatedLt: (ltSecPerKm: number) => void;
  selectedActivity: StravaActivity | null;
  onSelectActivity: (activity: StravaActivity | null) => void;
  onGoToProfile: () => void;
}

const GOAL_CARDS: Array<{ id: RaceGoalDistance; title: string; subtitle: string }> = [
  { id: '5k', title: '5 km', subtitle: 'Empezar o ganar chispa' },
  { id: '10k', title: '10 km', subtitle: 'Velocidad y resistencia' },
  { id: 'half_marathon', title: 'Media Maratón', subtitle: '21,1 km de fondo' },
  { id: 'marathon', title: 'Maratón', subtitle: 'El reto de 42,2 km' }
];

export const RunningTab: React.FC<RunningTabProps> = ({
  profile,
  strava,
  activities,
  activePlan,
  painArea,
  syncing,
  syncError,
  onSyncStrava,
  onConnectOAuth,
  onAddManualActivity,
  onSetActivePlan,
  onTogglePlanWorkout,
  onOpenExercise,
  onApplyEstimatedLt,
  selectedActivity,
  onSelectActivity,
  onGoToProfile
}) => {
  const uid = React.useId();
  const [subView, setSubView] = React.useState<'strava' | 'plan' | 'progress'>('strava');
  const [showManualModal, setShowManualModal] = React.useState(false);

  React.useEffect(() => {
    if (!selectedActivity && !showManualModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showManualModal) setShowManualModal(false);
        else if (selectedActivity) onSelectActivity(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedActivity, showManualModal, onSelectActivity]);
  const [manualName, setManualName] = React.useState('Rodaje suave');
  const [manualKm, setManualKm] = React.useState('8.0');
  const [manualMin, setManualMin] = React.useState('45');
  const [manualHr, setManualHr] = React.useState('142');
  const [manualElev, setManualElev] = React.useState('40');
  const [manualDate, setManualDate] = React.useState(() => new Date().toISOString().slice(0, 10));

  // Adaptive Plan Wizard & Week Navigator state
  const allPlans = React.useMemo(() => getAllPlans(), []);
  const currentPlanObj = activePlan ? getPlanById(activePlan.planId) : undefined;
  const [planWeekView, setPlanWeekView] = React.useState(1);
  const [changingPlan, setChangingPlan] = React.useState(false);

  const stravaInference = React.useMemo(
    () => inferRunnerFitnessFromStrava(activities, profile),
    [activities, profile]
  );

  const [goalDistance, setGoalDistance] = React.useState<RaceGoalDistance>(
    activePlan?.goalDistance || '10k'
  );
  const recommendation = React.useMemo(
    () => recommendPlanAndFrequency(goalDistance, stravaInference),
    [goalDistance, stravaInference]
  );

  const [chosenPlanId, setChosenPlanId] = React.useState<string>(recommendation.recommendedPlanId);
  const [daysPerWeek, setDaysPerWeek] = React.useState<number>(recommendation.recommendedDaysPerWeek);
  const [longRunWeekday, setLongRunWeekday] = React.useState<number>(
    activePlan?.longRunWeekday ?? 0
  );
  const [planStartDate, setPlanStartDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  React.useEffect(() => {
    setChosenPlanId(recommendation.recommendedPlanId);
    setDaysPerWeek(recommendation.recommendedDaysPerWeek);
  }, [recommendation.recommendedPlanId, recommendation.recommendedDaysPerWeek]);

  React.useEffect(() => {
    if (activePlan && currentPlanObj) {
      const diffDays = Math.floor(
        (Date.now() - new Date(`${activePlan.startDate}T00:00:00`).getTime()) / 86400000
      );
      const currentW = Math.max(
        1,
        Math.min(currentPlanObj.duration_weeks, Math.floor(diffDays / 7) + 1)
      );
      setPlanWeekView(currentW);
    }
  }, [activePlan?.planId, activePlan?.startDate, currentPlanObj]);

  const sortedActivities = React.useMemo(
    () => [...activities].sort((a, b) => b.start_date.localeCompare(a.start_date)),
    [activities]
  );

  const weekly = React.useMemo(
    () => analyzeWeeklyLoad(activities, profile),
    [activities, profile]
  );

  const progressStats = React.useMemo(
    () => buildRunningProgressStats(activities, profile, 6),
    [activities, profile]
  );

  const selectedAnalysis = selectedActivity ? analyzeActivity(selectedActivity, profile) : null;

  const weekSchedule = React.useMemo(() => {
    if (!activePlan) return [];
    return buildAdaptiveWeekSchedule(activePlan, planWeekView, profile, activities, painArea);
  }, [activePlan, planWeekView, profile, activities, painArea]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const km = parseFloat(manualKm.replace(',', '.'));
    const mins = parseFloat(manualMin.replace(',', '.'));
    const hr = parseFloat(manualHr);
    const elev = parseFloat(manualElev);
    if (Number.isNaN(km) || km <= 0 || Number.isNaN(mins) || mins <= 0) return;

    const meters = Math.round(km * 1000);
    const secs = Math.round(mins * 60);
    const iso = new Date(`${manualDate}T08:30:00`).toISOString();

    onAddManualActivity({
      id: Date.now(),
      name: manualName.trim() || 'Carrera manual',
      type: 'Run',
      sport_type: 'Run',
      start_date: iso,
      distance: meters,
      moving_time: secs,
      elapsed_time: secs,
      total_elevation_gain: Number.isNaN(elev) ? 0 : Math.round(elev),
      average_speed: meters / secs,
      average_heartrate: Number.isNaN(hr) || hr <= 0 ? undefined : Math.round(hr),
      source: 'manual'
    });
    setShowManualModal(false);
  };

  const handleCreateAdaptivePlan = () => {
    const assignment = buildWeekdayAssignment(daysPerWeek, longRunWeekday);
    if (Math.abs(stravaInference.estimatedLtPaceSecPerKm - profile.ltPaceSecPerKm) > 5) {
      onApplyEstimatedLt(stravaInference.estimatedLtPaceSecPerKm);
    }
    onSetActivePlan({
      planId: chosenPlanId,
      goalDistance,
      startDate: planStartDate,
      daysPerWeek,
      longRunWeekday,
      trainingWeekdays: assignment.trainingWeekdays,
      extraRunWeekdays: assignment.extraRunWeekdays,
      strengthWeekdays: assignment.strengthWeekdays,
      inferredLevel: stravaInference.level,
      adaptationNotes: stravaInference.adaptationTips,
      completedKeys: []
    });
    setChangingPlan(false);
  };

  // Efficiency SVG chart
  const effChart = React.useMemo(() => {
    const pts = progressStats.efficiencySeries;
    if (pts.length < 2) return null;
    const vals = pts.map((p) => p.efficiencyIndex);
    const minV = Math.min(...vals) - 0.3;
    const maxV = Math.max(...vals) + 0.3;
    const span = Math.max(0.5, maxV - minV);
    const w = 300;
    const h = 95;
    const coords = pts.map((p, i) => {
      const x = (i / (pts.length - 1)) * (w - 24) + 12;
      const y = h - 14 - ((p.efficiencyIndex - minV) / span) * (h - 26);
      return { x, y, ...p };
    });
    return {
      coords,
      polyline: coords.map((c) => `${c.x},${c.y}`).join(' '),
      w,
      h
    };
  }, [progressStats.efficiencySeries]);

  return (
    <div className="space-y-4">
      {/* 3-way Segmented Control */}
      <div className="grid grid-cols-3 rounded-2xl bg-paper-2 p-1 border border-rule">
        <button
          type="button"
          onClick={() => setSubView('strava')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
            subView === 'strava' ? 'bg-accent text-accent-ink' : 'text-ink-2 hover:text-ink'
          }`}
        >
          <Activity className="w-3.5 h-3.5" aria-hidden="true" />
          Strava
        </button>
        <button
          type="button"
          onClick={() => setSubView('plan')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
            subView === 'plan' ? 'bg-ok text-ok-ink' : 'text-ink-2 hover:text-ink'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
          Mi Plan
        </button>
        <button
          type="button"
          onClick={() => setSubView('progress')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
            subView === 'progress' ? 'bg-info text-info-ink' : 'text-ink-2 hover:text-ink'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
          Progreso
        </button>
      </div>

      {/* VIEW 1: STRAVA ACTIVITIES */}
      {subView === 'strava' && (
        <>
          <section className="rounded-2xl bg-paper-2 p-4 border border-rule">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-ink truncate">
                  {strava.mode === 'demo'
                    ? 'Strava (Modo demo)'
                    : `Strava (${strava.athleteName || 'Conectado'})`}
                </h2>
                <p className="text-[11px] text-muted mt-0.5">
                  {strava.lastSyncAt
                    ? `Última sync: ${new Date(strava.lastSyncAt).toLocaleTimeString('es-ES', {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}`
                    : 'Análisis automático con Science of Running'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowManualModal(true)}
                  className="inline-flex items-center gap-1 rounded-xl bg-paper-3 px-3 py-2 text-xs font-semibold text-ink-2 hover:text-ink whitespace-nowrap transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Manual
                </button>
                <button
                  type="button"
                  onClick={
                    strava.mode === 'demo'
                      ? strava.clientId.trim()
                        ? onConnectOAuth
                        : onGoToProfile
                      : onSyncStrava
                  }
                  disabled={syncing}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3 py-2 text-xs font-bold text-accent-ink whitespace-nowrap hover:bg-accent-hover transition-colors disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${syncing ? 'motion-safe:animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  {strava.mode === 'demo'
                    ? 'Conectar Strava'
                    : syncing
                      ? 'Sincronizando'
                      : 'Sincronizar'}
                </button>
              </div>
            </div>

            {syncError && (
              <div className="mt-3 rounded-xl bg-danger-soft border border-danger/35 px-3 py-2 text-xs text-danger">
                {syncError}
              </div>
            )}
          </section>

          <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">
                Progresión semanal (máx. +15 %)
              </h2>
              {weekly.loadChangePct !== null && (
                <span
                  className={`num text-xs font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap ${
                    weekly.progressionStatus === 'spike'
                      ? 'bg-warn-soft text-warn'
                      : weekly.progressionStatus === 'optimal'
                        ? 'bg-ok-soft text-ok'
                        : 'bg-info-soft text-info'
                  }`}
                >
                  {weekly.loadChangePct > 0 ? `+${weekly.loadChangePct}%` : `${weekly.loadChangePct}%`}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-paper-3 p-2.5">
                <p className="num text-base font-bold text-ink">{weekly.currentKm} km</p>
                <p className="text-[11px] text-muted">
                  Sem. ant.: <span className="num">{weekly.previousKm} km</span>
                </p>
              </div>
              <div className="rounded-xl bg-paper-3 p-2.5">
                <p className="num text-base font-bold text-accent">{weekly.currentLoad} pts</p>
                <p className="text-[11px] text-muted">
                  Sem. ant.: <span className="num">{weekly.previousLoad}</span>
                </p>
              </div>
              <div className="rounded-xl bg-paper-3 p-2.5">
                <p className="num text-base font-bold text-ink">{weekly.longestRunKm} km</p>
                <p className="text-[11px] text-muted">Tirada larga</p>
              </div>
            </div>

            <p className="text-xs text-ink-2 leading-relaxed">{weekly.progressionMessage}</p>

            {weekly.distributionAlert && (
              <div className="flex items-start gap-2 rounded-xl bg-warn-soft px-3 py-2 text-xs text-warn">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{weekly.distributionAlert}</span>
              </div>
            )}
          </section>

          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold text-muted px-1">
              Actividades (<span className="num">{sortedActivities.length}</span>)
            </h3>

            {sortedActivities.map((act) => {
              const analysis = analyzeActivity(act, profile);
              const dateLabel = new Date(act.start_date).toLocaleDateString('es-ES', {
                weekday: 'short',
                day: 'numeric',
                month: 'short'
              });
              return (
                <article
                  key={act.id}
                  className="rounded-2xl bg-paper-2 p-3.5 border border-rule space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted capitalize">{dateLabel}</span>
                    <span
                      className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-paper-3 whitespace-nowrap"
                      style={{ color: analysis.zoneColor }}
                    >
                      {analysis.zoneShortLabel} ({analysis.sessionType})
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-ink truncate">{act.name}</p>
                    <button
                      type="button"
                      onClick={() => onSelectActivity(act)}
                      className="shrink-0 rounded-lg bg-paper-3 px-2.5 py-1 text-xs font-semibold text-accent hover:text-accent-hover whitespace-nowrap transition-colors"
                    >
                      Detalle
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-xs pt-2 border-t border-rule">
                    <div>
                      <p className="text-[11px] text-muted">Distancia</p>
                      <p className="num font-semibold text-ink">{analysis.distanceKm} km</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted">Ritmo</p>
                      <p className="num font-semibold text-ink">{analysis.paceFormatted}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted">Pulso</p>
                      <p className="num font-semibold text-ink">
                        {act.average_heartrate ? `${Math.round(act.average_heartrate)}` : 'N/D'}
                        {analysis.hrrPct !== null ? (
                          <span className="text-[11px] text-muted"> ({analysis.hrrPct}%)</span>
                        ) : null}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted">Carga</p>
                      <p className="num font-semibold text-accent">{analysis.trainingLoad} pts</p>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        </>
      )}

      {/* VIEW 2: GUIDED ADAPTIVE TRAINING PLANS */}
      {subView === 'plan' && (
        <div className="space-y-4">
          {!activePlan || !currentPlanObj || changingPlan ? (
            <div className="space-y-3.5">
              {/* Step 1: Inferred Strava Fitness */}
              <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-ink flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                    1. Tu nivel según {stravaInference.isUsingDemoData ? 'historial demo' : 'Strava'}
                  </h2>
                  <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-bold text-accent whitespace-nowrap">
                    {stravaInference.levelLabelEs}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-paper-3 p-2.5">
                    <p className="num text-sm font-bold text-ink">{stravaInference.weeklyAvgKm} km</p>
                    <p className="text-[11px] text-muted">Media semanal</p>
                  </div>
                  <div className="rounded-xl bg-paper-3 p-2.5">
                    <p className="num text-sm font-bold text-ink">{stravaInference.weeklyAvgRuns}</p>
                    <p className="text-[11px] text-muted">Salidas/sem</p>
                  </div>
                  <div className="rounded-xl bg-paper-3 p-2.5">
                    <p className="num text-sm font-bold text-ink">{stravaInference.longestRunKm} km</p>
                    <p className="text-[11px] text-muted">Tirada máx.</p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl bg-paper-3 px-3 py-2 text-xs">
                  <span className="text-ink-2">
                    Ritmo umbral estimado:{' '}
                    <strong className="num text-ok">
                      {formatPace(stravaInference.estimatedLtPaceSecPerKm)}/km
                    </strong>
                  </span>
                  {Math.abs(stravaInference.estimatedLtPaceSecPerKm - profile.ltPaceSecPerKm) > 5 && (
                    <button
                      type="button"
                      onClick={() => onApplyEstimatedLt(stravaInference.estimatedLtPaceSecPerKm)}
                      className="text-xs font-semibold text-accent whitespace-nowrap"
                    >
                      Aplicar a perfil
                    </button>
                  )}
                </div>

                <ul className="space-y-1 text-[11px] text-ink-2 leading-snug list-disc pl-4">
                  {stravaInference.adaptationTips.map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ul>
              </section>

              {/* Step 2: Goal Distance + Recommended Plan */}
              <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-ink">2. ¿Cuál es tu objetivo?</h2>
                  {activePlan && (
                    <button
                      type="button"
                      onClick={() => setChangingPlan(false)}
                      className="text-xs text-muted hover:text-ink whitespace-nowrap"
                    >
                      Cancelar
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {GOAL_CARDS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGoalDistance(g.id)}
                      className={`text-left rounded-xl p-3 border transition-colors ${
                        goalDistance === g.id
                          ? 'bg-ok-soft border-ok text-ink'
                          : 'bg-paper-3 border-transparent text-ink-2 hover:text-ink'
                      }`}
                    >
                      <p className="text-sm font-bold">{g.title}</p>
                      <p className="text-[11px] text-muted">{g.subtitle}</p>
                    </button>
                  ))}
                </div>

                <div className="rounded-xl bg-paper-3 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-ok-soft text-ok whitespace-nowrap">
                      Plan recomendado
                    </span>
                    <span className="num text-[11px] text-muted">
                      {getPlanById(chosenPlanId)?.duration_weeks} semanas
                    </span>
                  </div>
                  <p className="text-xs font-bold text-ink">
                    {getPlanById(chosenPlanId)?.name_es}
                  </p>
                  <p className="text-[11px] text-ink-2 leading-relaxed">
                    {recommendation.reasonEs}
                  </p>

                  {recommendation.alternativePlanId && (
                    <div className="flex gap-2 pt-1">
                      {[recommendation.recommendedPlanId, recommendation.alternativePlanId].map(
                        (pid) => {
                          const pObj = allPlans.find((x) => x.id === pid);
                          if (!pObj) return null;
                          return (
                            <button
                              key={pid}
                              type="button"
                              onClick={() => setChosenPlanId(pid)}
                              className={`flex-1 rounded-xl py-1.5 px-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                                chosenPlanId === pid
                                  ? 'bg-ok text-ok-ink'
                                  : 'bg-paper-2 text-ink-2 hover:text-ink'
                              }`}
                            >
                              {pObj.level === 'beginner' ? '12 sem (Base)' : '24 sem (Avanzado)'}
                            </button>
                          );
                        }
                      )}
                    </div>
                  )}

                  {recommendation.readinessWarning && (
                    <div className="flex items-start gap-2 rounded-xl bg-warn-soft px-3 py-2 text-[11px] text-warn">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{recommendation.readinessWarning}</span>
                    </div>
                  )}
                </div>
              </section>

              {/* Step 3: Weekly Frequency & Schedule */}
              <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
                <div>
                  <h2 className="text-sm font-bold text-ink">
                    3. ¿Cuántos días a la semana quieres correr?
                  </h2>
                  <p className="text-[11px] text-muted mt-0.5">
                    Recomendación bibliográfica para tu objetivo:{' '}
                    <strong className="num text-ok">{recommendation.recommendedRangeText}</strong>
                  </p>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {[3, 4, 5, 6].map((d) => {
                    const isRec = d === recommendation.recommendedDaysPerWeek;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDaysPerWeek(d)}
                        className={`rounded-xl py-2.5 text-xs font-bold whitespace-nowrap transition-colors ${
                          daysPerWeek === d
                            ? 'bg-accent text-accent-ink'
                            : 'bg-paper-3 text-ink-2 hover:text-ink'
                        }`}
                      >
                        <span className="num">{d}</span> días
                        {isRec && (
                          <span
                            className={`block text-[10px] font-semibold ${
                              daysPerWeek === d ? 'text-accent-ink' : 'text-ok'
                            }`}
                          >
                            Recom.
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label htmlFor={`${uid}-plan-start`} className="block text-muted mb-1">
                      Fecha de inicio
                    </label>
                    <input
                      id={`${uid}-plan-start`}
                      type="date"
                      value={planStartDate}
                      onChange={(e) => setPlanStartDate(e.target.value)}
                      className="num w-full rounded-xl bg-paper-3 border border-rule-strong px-2.5 py-2 text-ink"
                    />
                  </div>
                  <div>
                    <label htmlFor={`${uid}-long-day`} className="block text-muted mb-1">
                      Día de tirada larga
                    </label>
                    <select
                      id={`${uid}-long-day`}
                      value={longRunWeekday}
                      onChange={(e) => setLongRunWeekday(Number(e.target.value))}
                      className="w-full rounded-xl bg-paper-3 border border-rule-strong px-2.5 py-2 text-ink"
                    >
                      <option value={0}>Domingo</option>
                      <option value={6}>Sábado</option>
                    </select>
                  </div>
                </div>

                <div className="rounded-xl bg-paper-3 p-3 text-[11px] text-ink-2 space-y-1">
                  <p className="font-semibold text-ink">Cómo queda tu semana tipo:</p>
                  <p>
                    <strong className="text-ink">3 sesiones clave de running</strong> separadas por
                    días de recuperación.
                  </p>
                  {daysPerWeek > 3 && (
                    <p>
                      <strong className="text-ink">
                        <span className="num">{daysPerWeek - 3}</span> rodaje(s) suave(s) extra
                      </strong>{' '}
                      (limitados al 50 % y 33 % de tu tirada larga).
                    </p>
                  )}
                  <p>
                    <strong className="text-ink">2 sesiones de fuerza</strong> (4 ejercicios de
                    cadera, rodilla, gemelo y core) junto con{' '}
                    <strong className="text-ink">movilidad y técnica</strong> antes de correr.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCreateAdaptivePlan}
                  className="w-full rounded-xl bg-accent py-3 text-sm font-bold text-accent-ink hover:bg-accent-hover transition-colors whitespace-nowrap"
                >
                  Crear mi plan adaptado
                </button>
              </section>
            </div>
          ) : (
            <div className="space-y-3">
              <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-ink">{currentPlanObj.name_es}</h2>
                    <p className="text-[11px] text-muted mt-0.5">
                      Inicio <span className="num">{activePlan.startDate}</span>,{' '}
                      <span className="num">{activePlan.daysPerWeek || 3}</span> días carrera y 2 fuerza
                    </p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setChangingPlan(true)}
                      className="rounded-xl bg-paper-3 px-2.5 py-1.5 text-[11px] font-semibold text-ink-2 hover:text-ink whitespace-nowrap"
                    >
                      Reconfigurar
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetActivePlan(null)}
                      className="rounded-xl bg-danger-soft px-2.5 py-1.5 text-[11px] font-semibold text-danger whitespace-nowrap"
                    >
                      Quitar
                    </button>
                  </div>
                </div>

                {activePlan.adaptationNotes && activePlan.adaptationNotes.length > 0 && (
                  <ul className="rounded-xl bg-paper-3 px-3.5 py-2.5 text-[11px] text-ink-2 space-y-1 list-disc pl-7">
                    {activePlan.adaptationNotes.slice(0, 2).map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                )}

                {/* Week Navigator */}
                <div className="flex items-center justify-between rounded-xl bg-paper-3 px-3 py-2">
                  <button
                    type="button"
                    disabled={planWeekView <= 1}
                    onClick={() => setPlanWeekView((w) => Math.max(1, w - 1))}
                    aria-label="Semana anterior"
                    className="p-1.5 rounded-lg text-ink-2 hover:text-ink"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <div className="text-center">
                    <p className="text-xs font-bold text-ink">
                      Semana <span className="num">{planWeekView}</span> de{' '}
                      <span className="num">{currentPlanObj.duration_weeks}</span>
                    </p>
                    <p className="text-[11px] text-ok">
                      Fase: {currentPlanObj.weeks[planWeekView - 1]?.phase}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={planWeekView >= currentPlanObj.duration_weeks}
                    onClick={() =>
                      setPlanWeekView((w) => Math.min(currentPlanObj.duration_weeks, w + 1))
                    }
                    aria-label="Semana siguiente"
                    className="p-1.5 rounded-lg text-ink-2 hover:text-ink"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {currentPlanObj.weeks[planWeekView - 1]?.notes && (
                  <p className="text-[11px] text-warn bg-warn-soft rounded-xl px-3 py-2">
                    {currentPlanObj.weeks[planWeekView - 1]?.notes}
                  </p>
                )}
              </section>

              {/* Integrated 7-Day Schedule (Running + Strength + Mobility/Drills) */}
              {weekSchedule.map((day) => {
                const isRest = day.role === 'rest';
                return (
                  <article
                    key={day.weekday}
                    className={`rounded-2xl bg-paper-2 p-4 border space-y-2.5 ${
                      isRest ? 'border-rule opacity-90' : 'border-rule-strong'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-ink">{day.weekdayLabel}</span>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
                            day.role === 'long_run'
                              ? 'bg-accent-soft text-accent'
                              : day.role === 'key_run'
                                ? 'bg-warn-soft text-warn'
                                : day.role === 'extra_easy'
                                  ? 'bg-ok-soft text-ok'
                                  : 'bg-paper-3 text-muted'
                          }`}
                        >
                          {day.roleLabel}
                        </span>
                      </div>
                      {day.workoutKey && (
                        <button
                          type="button"
                          disabled={day.status === 'completed_strava'}
                          onClick={() => onTogglePlanWorkout(day.workoutKey!)}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                            day.status === 'completed_strava'
                              ? 'bg-accent-soft text-accent disabled:opacity-100 disabled:cursor-default'
                              : day.status === 'completed_manual'
                                ? 'bg-ok-soft text-ok'
                                : 'bg-paper-3 text-muted hover:text-ink'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          {day.status === 'completed_strava'
                            ? 'Strava'
                            : day.status === 'completed_manual'
                              ? 'Hecho'
                              : 'Marcar'}
                        </button>
                      )}
                    </div>

                    {day.workout && (
                      <p className="text-sm font-semibold text-ink">{day.workout.summary_es}</p>
                    )}

                    {day.paceLines.length > 0 && (
                      <div className="space-y-1 rounded-xl bg-paper-3 p-3">
                        {day.paceLines.map((line, i) => (
                          <p key={i} className="text-[11px] text-ink-2">
                            {line}
                          </p>
                        ))}
                        {day.extraRunRuleNote && (
                          <p className="text-[11px] text-ok pt-0.5">{day.extraRunRuleNote}</p>
                        )}
                      </div>
                    )}

                    {/* Objective & Scientific Rationale */}
                    <div className="pt-2.5 border-t border-rule space-y-1.5 text-xs">
                      <p className="text-ink-2 leading-snug">
                        <strong className="text-ok">Objetivo:</strong> {day.explanation.objective}
                      </p>
                      <details>
                        <summary className="cursor-pointer text-xs font-semibold text-info">
                          ¿Por qué se hace así?
                        </summary>
                        <div className="mt-1.5 space-y-1 text-ink-2 leading-relaxed">
                          <p>{day.explanation.whyThisWay}</p>
                          <p className="text-warn">
                            <strong>Clave práctica:</strong> {day.explanation.keyCue}
                          </p>
                          {day.explanation.strengthWhy && (
                            <p className="text-ink-2">
                              <strong className="text-warn">Fuerza hoy:</strong>{' '}
                              {day.explanation.strengthWhy}
                            </p>
                          )}
                          {day.explanation.routineWhy && (
                            <p className="text-ink-2">
                              <strong className="text-ok">Movilidad y técnica:</strong>{' '}
                              {day.explanation.routineWhy}
                            </p>
                          )}
                        </div>
                      </details>
                    </div>

                    {day.preRunExercises.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-rule">
                        <p className="text-[11px] text-muted">
                          {isRest
                            ? 'Movilidad activa opcional:'
                            : 'Pre-carrera (movilidad y técnica):'}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {day.preRunExercises.map((ex) => (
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

                    {day.hasStrength && day.strengthExercises.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-rule">
                        <p className="text-[11px] font-semibold text-warn flex items-center gap-1">
                          <Dumbbell className="w-3.5 h-3.5" aria-hidden="true" /> Fuerza del día
                          (después de correr o en otro momento):
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {day.strengthExercises.map((ex) => (
                            <button
                              key={ex.id}
                              type="button"
                              onClick={() => onOpenExercise(ex.id)}
                              className="rounded-lg bg-warn-soft px-2 py-1 text-[11px] font-medium text-warn whitespace-nowrap"
                            >
                              {ex.name} ({ex.dosageLabel})
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {day.postRunExercises.length > 0 && !isRest && (
                      <p className="text-[11px] text-muted">
                        Post-carrera: {day.postRunExercises.map((e) => e.name).join(', ')}
                      </p>
                    )}

                    {day.matchedActivity && (
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-rule">
                        <span className="text-[11px] text-muted truncate">
                          Vinculada: {day.matchedActivity.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSelectActivity(day.matchedActivity!)}
                          className="inline-flex items-center gap-0.5 text-xs text-accent font-semibold whitespace-nowrap shrink-0"
                        >
                          Abrir carrera
                          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 3: RUNNING PROGRESS CHARTS */}
      {subView === 'progress' && (
        <div className="space-y-4">
          {/* Weekly Km Bar Chart */}
          <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
            <h2 className="text-sm font-bold text-ink">Kilómetros semanales (últimas 6 sem.)</h2>
            {(() => {
              const maxKm = Math.max(10, ...progressStats.weeklyBars.map((b) => b.km));
              return (
                <div className="grid grid-cols-6 gap-2 items-end h-32 pt-4">
                  {progressStats.weeklyBars.map((b, i) => {
                    const hPct = Math.max(6, Math.round((b.km / maxKm) * 100));
                    return (
                      <div key={i} className="flex flex-col items-center gap-1 h-full justify-end">
                        <span className="num text-[11px] font-semibold text-ink">{b.km}</span>
                        <div className="w-full bg-paper-3 rounded-t-lg h-20 flex items-end overflow-hidden">
                          <div
                            className="w-full h-full origin-bottom bg-accent rounded-t-lg transition-transform duration-300 ease-out"
                            style={{ transform: `scaleY(${hPct / 100})` }}
                          />
                        </div>
                        <span className="text-[10px] text-muted">{b.label}</span>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </section>

          {/* Aerobic Efficiency Chart */}
          <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-2.5">
            <div>
              <h2 className="text-sm font-bold text-ink">Eficiencia al correr (Ritmo vs. Pulso)</h2>
              <p className="text-[11px] text-muted mt-0.5">
                Cuanto más arriba sube la línea, más rápido corres con las mismas pulsaciones.
              </p>
            </div>

            {effChart ? (
              <div className="rounded-xl bg-paper-3 p-3">
                <svg
                  viewBox={`0 0 ${effChart.w} ${effChart.h}`}
                  className="w-full h-28"
                  role="img"
                  aria-label="Evolución de la eficiencia aeróbica en las últimas semanas"
                >
                  <polyline
                    fill="none"
                    stroke="var(--color-info)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={effChart.polyline}
                  />
                  {effChart.coords.map((pt, i) => (
                    <circle key={i} cx={pt.x} cy={pt.y} r="3" fill="var(--color-ink)" />
                  ))}
                </svg>
                <div className="flex justify-between text-[11px] text-muted mt-1">
                  <span className="num">
                    Inicio: {formatPace(effChart.coords[0].paceSecPerKm)}/km ({effChart.coords[0].hrrPct}%)
                  </span>
                  <span className="num">
                    Última: {formatPace(effChart.coords[effChart.coords.length - 1].paceSecPerKm)}/km (
                    {effChart.coords[effChart.coords.length - 1].hrrPct}%)
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted">
                Necesitas al menos 2 carreras con pulso registrado para ver la tendencia de eficiencia.
              </p>
            )}
          </section>

          {/* Zone Distribution */}
          <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-2.5">
            <h2 className="text-sm font-bold text-ink">Distribución de tiempo por zonas</h2>
            <div className="space-y-2.5">
              {progressStats.zoneMinutes.map((z) => {
                const pct =
                  progressStats.totalMinutes > 0
                    ? Math.round((z.minutes / progressStats.totalMinutes) * 100)
                    : 0;
                return (
                  <div key={z.id}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-ink-2">{z.label}</span>
                      <span className="num text-muted">
                        {z.minutes} min ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-paper-3 overflow-hidden">
                      <div
                        className="h-full w-full origin-left rounded-full transition-transform duration-300 ease-out"
                        style={{
                          transform: `scaleX(${Math.max(0.01, pct / 100)})`,
                          backgroundColor: z.color
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* Activity Detail Bottom Sheet */}
      {selectedActivity && selectedAnalysis && (
        <div
          className="fixed inset-0 z-50 bg-scrim flex items-end justify-center"
          onClick={() => onSelectActivity(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${uid}-activity-title`}
        >
          <div
            className="w-full max-w-md rounded-t-3xl bg-paper-2 border-t border-rule-strong p-5 space-y-4 max-h-[85vh] overflow-y-auto safe-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 id={`${uid}-activity-title`} className="text-lg font-bold text-ink">
                  {selectedActivity.name}
                </h3>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span>
                    {new Date(selectedActivity.start_date).toLocaleString('es-ES', {
                      dateStyle: 'medium',
                      timeStyle: 'short'
                    })}
                  </span>
                  <span
                    className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-paper-3"
                    style={{ color: selectedAnalysis.zoneColor }}
                  >
                    {selectedAnalysis.zoneName} ({selectedAnalysis.sessionType})
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectActivity(null)}
                className="p-2 rounded-full bg-paper-3 text-ink-2 hover:text-ink shrink-0"
                aria-label="Cerrar detalle"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-paper-3 p-3">
                <p className="text-[11px] text-muted">Distancia</p>
                <p className="num text-base font-bold text-ink">{selectedAnalysis.distanceKm} km</p>
              </div>
              <div className="rounded-xl bg-paper-3 p-3">
                <p className="text-[11px] text-muted">Tiempo</p>
                <p className="num text-base font-bold text-ink">
                  {formatDuration(selectedActivity.moving_time)}
                </p>
              </div>
              <div className="rounded-xl bg-paper-3 p-3">
                <p className="text-[11px] text-muted">Ritmo medio</p>
                <p className="num text-base font-bold text-ink">{selectedAnalysis.paceFormatted}</p>
              </div>
              <div className="rounded-xl bg-paper-3 p-3">
                <p className="text-[11px] text-muted flex items-center gap-1">
                  <Heart className="w-3 h-3 text-danger" aria-hidden="true" /> Pulso medio
                </p>
                <p className="num text-base font-bold text-ink">
                  {selectedActivity.average_heartrate
                    ? `${Math.round(selectedActivity.average_heartrate)} ppm`
                    : 'N/D'}
                </p>
                {selectedAnalysis.hrrPct !== null && (
                  <p className="num text-[11px] text-muted">
                    {selectedAnalysis.hrrPct}% esfuerzo cardiaco
                  </p>
                )}
              </div>
              <div className="rounded-xl bg-paper-3 p-3">
                <p className="text-[11px] text-muted flex items-center gap-1">
                  <Zap className="w-3 h-3 text-accent" aria-hidden="true" /> Carga
                </p>
                <p className="num text-base font-bold text-accent">
                  {selectedAnalysis.trainingLoad} pts
                </p>
                <p className="num text-[11px] text-muted">
                  Esfuerzo {selectedAnalysis.estimatedRpe}/10
                </p>
              </div>
              <div className="rounded-xl bg-paper-3 p-3">
                <p className="text-[11px] text-muted flex items-center gap-1">
                  <Mountain className="w-3 h-3 text-ok" aria-hidden="true" /> Desnivel y kcal
                </p>
                <p className="num text-base font-bold text-ink">
                  +{Math.round(selectedActivity.total_elevation_gain)} m
                </p>
                <p className="num text-[11px] text-muted">{selectedAnalysis.estimatedKcal} kcal</p>
              </div>
            </div>

            {selectedAnalysis.cadenceSpm && (
              <div className="flex items-center justify-between rounded-xl bg-paper-3 px-3.5 py-2.5 text-xs">
                <span className="text-muted flex items-center gap-1.5">
                  <Timer className="w-3.5 h-3.5 text-info" aria-hidden="true" /> Cadencia media
                </span>
                <span className="num font-semibold text-ink">
                  {selectedAnalysis.cadenceSpm} pasos/min
                </span>
              </div>
            )}

            <div className="rounded-xl bg-paper-3 p-3.5 space-y-2">
              <p className="text-xs font-semibold text-ink flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-accent" aria-hidden="true" /> Objetivo
                fisiológico y por qué suma
              </p>
              <p className="text-xs text-ink-2 leading-relaxed">
                {selectedAnalysis.physiologicalTarget}
              </p>
              {(() => {
                const role =
                  selectedAnalysis.sessionType === 'Tirada larga' ? 'long_run' : 'key_run';
                const workoutType =
                  selectedAnalysis.zoneId === 'VO2' || selectedAnalysis.zoneId === 'AC'
                    ? 'interval_training'
                    : selectedAnalysis.zoneId === 'LT' || selectedAnalysis.zoneId === 'MP'
                      ? 'fast_continuous_run'
                      : selectedAnalysis.sessionType === 'Tirada larga'
                        ? 'long_run'
                        : 'easy_continuous_run';
                const exp = explainScheduledSession(
                  role,
                  { day_index: 1, type: workoutType, summary_es: selectedActivity.name, segments: [] },
                  'Base',
                  false,
                  0
                );
                return (
                  <p className="text-[11px] text-muted leading-relaxed pt-2 border-t border-rule">
                    <strong className="text-info">Por qué funciona:</strong> {exp.whyThisWay}
                  </p>
                );
              })()}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted">Feedback Science of Running</p>
              {selectedAnalysis.insights.map((tip, idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-ok-soft px-3.5 py-2.5 text-xs text-ok leading-relaxed"
                >
                  {tip}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Manual Run Modal */}
      {showManualModal && (
        <div
          className="fixed inset-0 z-50 bg-scrim flex items-end justify-center"
          onClick={() => setShowManualModal(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${uid}-manual-title`}
        >
          <form
            onSubmit={handleManualSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl bg-paper-2 border-t border-rule-strong p-5 space-y-3.5 max-h-[85vh] overflow-y-auto safe-bottom"
          >
            <div className="flex items-center justify-between">
              <h3 id={`${uid}-manual-title`} className="text-base font-bold text-ink">
                Añadir carrera manual
              </h3>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                aria-label="Cerrar formulario"
                className="p-2 rounded-full bg-paper-3 text-ink-2 hover:text-ink"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div>
              <label htmlFor={`${uid}-m-name`} className="block text-xs text-muted mb-1">
                Nombre de la sesión
              </label>
              <input
                id={`${uid}-m-name`}
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                className="w-full rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-sm text-ink"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor={`${uid}-m-km`} className="block text-xs text-muted mb-1">
                  Distancia (km)
                </label>
                <input
                  id={`${uid}-m-km`}
                  type="number"
                  step="0.1"
                  inputMode="decimal"
                  value={manualKm}
                  onChange={(e) => setManualKm(e.target.value)}
                  className="num w-full rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-sm text-ink"
                />
              </div>
              <div>
                <label htmlFor={`${uid}-m-min`} className="block text-xs text-muted mb-1">
                  Duración (min)
                </label>
                <input
                  id={`${uid}-m-min`}
                  type="number"
                  inputMode="numeric"
                  value={manualMin}
                  onChange={(e) => setManualMin(e.target.value)}
                  className="num w-full rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-sm text-ink"
                />
              </div>
              <div>
                <label htmlFor={`${uid}-m-hr`} className="block text-xs text-muted mb-1">
                  Pulso medio (ppm)
                </label>
                <input
                  id={`${uid}-m-hr`}
                  type="number"
                  inputMode="numeric"
                  value={manualHr}
                  onChange={(e) => setManualHr(e.target.value)}
                  className="num w-full rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-sm text-ink"
                />
              </div>
              <div>
                <label htmlFor={`${uid}-m-elev`} className="block text-xs text-muted mb-1">
                  Desnivel + (m)
                </label>
                <input
                  id={`${uid}-m-elev`}
                  type="number"
                  inputMode="numeric"
                  value={manualElev}
                  onChange={(e) => setManualElev(e.target.value)}
                  className="num w-full rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-sm text-ink"
                />
              </div>
            </div>

            <div>
              <label htmlFor={`${uid}-m-date`} className="block text-xs text-muted mb-1">
                Fecha
              </label>
              <input
                id={`${uid}-m-date`}
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="num w-full rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-sm text-ink"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-accent py-3 text-sm font-bold text-accent-ink hover:bg-accent-hover transition-colors whitespace-nowrap"
            >
              Guardar y analizar
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
