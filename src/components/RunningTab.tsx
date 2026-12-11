import React from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Heart,
  Mountain,
  Plus,
  RefreshCw,
  Timer,
  X,
  Zap
} from 'lucide-react';
import type { ActiveTrainingPlan, StravaActivity, StravaConfig, UserProfile } from '../types';
import {
  analyzeActivity,
  analyzeWeeklyLoad,
  buildRunningProgressStats,
  formatDuration,
  formatPace
} from '../lib/running';
import {
  formatWorkoutWithPaces,
  getAllPlans,
  getPlanById,
  matchStravaToPlanWeek
} from '../lib/plans';

interface RunningTabProps {
  profile: UserProfile;
  strava: StravaConfig;
  activities: StravaActivity[];
  activePlan: ActiveTrainingPlan | null;
  syncing: boolean;
  syncError: string | null;
  onSyncStrava: () => void;
  onConnectOAuth: () => void;
  onAddManualActivity: (activity: StravaActivity) => void;
  onSetActivePlan: (plan: ActiveTrainingPlan | null) => void;
  onTogglePlanWorkout: (workoutKey: string) => void;
  selectedActivity: StravaActivity | null;
  onSelectActivity: (activity: StravaActivity | null) => void;
  onGoToProfile: () => void;
}

const WEEKDAY_NAMES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export const RunningTab: React.FC<RunningTabProps> = ({
  profile,
  strava,
  activities,
  activePlan,
  syncing,
  syncError,
  onSyncStrava,
  onConnectOAuth,
  onAddManualActivity,
  onSetActivePlan,
  onTogglePlanWorkout,
  selectedActivity,
  onSelectActivity,
  onGoToProfile
}) => {
  const [subView, setSubView] = React.useState<'strava' | 'plan' | 'progress'>('strava');
  const [showManualModal, setShowManualModal] = React.useState(false);
  const [manualName, setManualName] = React.useState('Rodaje suave');
  const [manualKm, setManualKm] = React.useState('8.0');
  const [manualMin, setManualMin] = React.useState('45');
  const [manualHr, setManualHr] = React.useState('142');
  const [manualElev, setManualElev] = React.useState('40');
  const [manualDate, setManualDate] = React.useState(() => new Date().toISOString().slice(0, 10));

  // Plan selector & week navigator state
  const allPlans = React.useMemo(() => getAllPlans(), []);
  const currentPlanObj = activePlan ? getPlanById(activePlan.planId) : undefined;
  const [planWeekView, setPlanWeekView] = React.useState(1);
  const [changingPlan, setChangingPlan] = React.useState(false);
  const [planStartDate, setPlanStartDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [planWeekdays, setPlanWeekdays] = React.useState<[number, number, number]>([2, 4, 0]);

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

  const weekMatchedWorkouts = React.useMemo(() => {
    if (!activePlan) return [];
    return matchStravaToPlanWeek(activePlan, planWeekView, activities, profile);
  }, [activePlan, planWeekView, activities, profile]);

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

  const toggleWeekdaySlot = (slotIdx: 0 | 1 | 2, day: number) => {
    const next: [number, number, number] = [...planWeekdays] as [number, number, number];
    next[slotIdx] = day;
    setPlanWeekdays(next);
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
      <div className="grid grid-cols-3 rounded-2xl bg-[#131A26] p-1 border border-white/5">
        <button
          type="button"
          onClick={() => setSubView('strava')}
          className={`flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold transition-colors ${
            subView === 'strava' ? 'bg-[#FC4C02] text-white' : 'text-slate-300'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          Strava
        </button>
        <button
          type="button"
          onClick={() => setSubView('plan')}
          className={`flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold transition-colors ${
            subView === 'plan' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          Mi Plan
        </button>
        <button
          type="button"
          onClick={() => setSubView('progress')}
          className={`flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold transition-colors ${
            subView === 'progress' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          Progreso
        </button>
      </div>

      {/* VIEW 1: STRAVA ACTIVITIES */}
      {subView === 'strava' && (
        <>
          <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-block w-2 h-2 rounded-full bg-[#FC4C02]" />
                  <h2 className="text-sm font-bold text-white">
                    {strava.mode === 'demo'
                      ? 'Strava (Modo Demo)'
                      : `Strava · ${strava.athleteName || 'Conectado'}`}
                  </h2>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {strava.lastSyncAt
                    ? `Última sync: ${new Date(strava.lastSyncAt).toLocaleTimeString('es-ES', {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}`
                    : 'Análisis automático con Science of Running'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowManualModal(true)}
                  className="inline-flex items-center gap-1 rounded-xl bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 active:scale-95"
                >
                  <Plus className="w-3.5 h-3.5" />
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
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#FC4C02] px-3 py-2 text-xs font-semibold text-white active:scale-95 disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  {strava.mode === 'demo'
                    ? 'Conectar Strava'
                    : syncing
                      ? 'Sincronizando'
                      : 'Sincronizar'}
                </button>
              </div>
            </div>

            {syncError && (
              <div className="mt-3 rounded-xl bg-red-500/15 border border-red-500/30 px-3 py-2 text-xs text-red-200">
                {syncError}
              </div>
            )}
          </div>

          <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Carga semanal (10–15 %)
              </span>
              {weekly.loadChangePct !== null && (
                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                    weekly.progressionStatus === 'spike'
                      ? 'bg-amber-500/20 text-amber-300'
                      : weekly.progressionStatus === 'optimal'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-sky-500/20 text-sky-300'
                  }`}
                >
                  {weekly.loadChangePct > 0 ? `+${weekly.loadChangePct}%` : `${weekly.loadChangePct}%`}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-[#0B0F17] p-2.5">
                <p className="text-base font-bold text-white">{weekly.currentKm} km</p>
                <p className="text-[10px] text-slate-400">Prev: {weekly.previousKm} km</p>
              </div>
              <div className="rounded-2xl bg-[#0B0F17] p-2.5">
                <p className="text-base font-bold text-[#FC4C02]">{weekly.currentLoad}</p>
                <p className="text-[10px] text-slate-400">Prev: {weekly.previousLoad}</p>
              </div>
              <div className="rounded-2xl bg-[#0B0F17] p-2.5">
                <p className="text-base font-bold text-white">{weekly.longestRunKm} km</p>
                <p className="text-[10px] text-slate-400">Tirada larga</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{weekly.progressionMessage}</p>

            {weekly.distributionAlert && (
              <div className="flex items-start gap-2 rounded-xl bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                <span>{weekly.distributionAlert}</span>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 px-1">
              Actividades ({sortedActivities.length})
            </h3>

            {sortedActivities.map((act) => {
              const analysis = analyzeActivity(act, profile);
              const dateLabel = new Date(act.start_date).toLocaleDateString('es-ES', {
                weekday: 'short',
                day: 'numeric',
                month: 'short'
              });
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => onSelectActivity(act)}
                  className="w-full text-left rounded-2xl bg-[#131A26] p-3.5 border border-white/5 hover:border-white/15 active:scale-[0.99] transition-all"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400 capitalize">{dateLabel}</span>
                    <span
                      className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor: `${analysis.zoneColor}22`,
                        color: analysis.zoneColor
                      }}
                    >
                      {analysis.zoneId} · {analysis.sessionType}
                    </span>
                  </div>

                  <p className="mt-1 text-sm font-semibold text-white truncate">{act.name}</p>

                  <div className="mt-2.5 grid grid-cols-4 gap-2 text-xs">
                    <div>
                      <p className="text-[10px] text-slate-400">Distancia</p>
                      <p className="font-semibold text-white">{analysis.distanceKm} km</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400">Ritmo</p>
                      <p className="font-semibold text-white">{analysis.paceFormatted}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400">FC / %HRR</p>
                      <p className="font-semibold text-white">
                        {act.average_heartrate ? `${Math.round(act.average_heartrate)}` : '—'}
                        {analysis.hrrPct !== null ? (
                          <span className="text-[10px] text-slate-400"> ({analysis.hrrPct}%)</span>
                        ) : null}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400">Carga</p>
                      <p className="font-semibold text-[#FC4C02]">{analysis.trainingLoad} u.a.</p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* VIEW 2: TRAINING PLANS (7 PLANS) */}
      {subView === 'plan' && (
        <div className="space-y-4">
          {!activePlan || !currentPlanObj || changingPlan ? (
            <div className="space-y-3">
              <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white">Elige tu plan de entrenamiento</h2>
                  {activePlan && (
                    <button
                      type="button"
                      onClick={() => setChangingPlan(false)}
                      className="text-xs text-slate-400"
                    >
                      Cancelar
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="block text-slate-400 mb-1">Fecha de inicio</label>
                    <input
                      type="date"
                      value={planStartDate}
                      onChange={(e) => setPlanStartDate(e.target.value)}
                      className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-2.5 py-1.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-400 mb-1">3 días/semana</label>
                    <div className="grid grid-cols-3 gap-1">
                      {([0, 1, 2] as const).map((slot) => (
                        <select
                          key={slot}
                          value={planWeekdays[slot]}
                          onChange={(e) => toggleWeekdaySlot(slot, Number(e.target.value))}
                          className="rounded-lg bg-[#0B0F17] border border-white/10 px-1 py-1.5 text-[11px] text-white"
                        >
                          {WEEKDAY_NAMES.map((name, dIdx) => (
                            <option key={name} value={dIdx}>
                              {name}
                            </option>
                          ))}
                        </select>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {allPlans.map((p) => (
                <div
                  key={p.id}
                  className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300">
                      {p.duration_weeks} semanas · {p.workouts_per_week} días/sem
                    </span>
                    <span className="text-[11px] text-slate-400 capitalize">{p.level}</span>
                  </div>
                  <h3 className="text-sm font-bold text-white">{p.name_es}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{p.description}</p>
                  <button
                    type="button"
                    onClick={() => {
                      onSetActivePlan({
                        planId: p.id,
                        startDate: planStartDate,
                        trainingWeekdays: planWeekdays,
                        completedKeys: []
                      });
                      setChangingPlan(false);
                    }}
                    className="w-full rounded-xl bg-emerald-500 py-2 text-xs font-bold text-slate-950 active:scale-[0.99]"
                  >
                    Activar plan
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-white">{currentPlanObj.name_es}</h2>
                    <p className="text-[11px] text-slate-400">
                      Inicio {activePlan.startDate} · Días:{' '}
                      {activePlan.trainingWeekdays.map((d) => WEEKDAY_NAMES[d]).join(', ')}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setChangingPlan(true)}
                      className="rounded-xl bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-200"
                    >
                      Cambiar
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetActivePlan(null)}
                      className="rounded-xl bg-red-500/15 px-2.5 py-1 text-[11px] font-semibold text-red-300"
                    >
                      Quitar
                    </button>
                  </div>
                </div>

                {/* Week Navigator */}
                <div className="flex items-center justify-between rounded-2xl bg-[#0B0F17] px-3 py-2">
                  <button
                    type="button"
                    onClick={() => setPlanWeekView((w) => Math.max(1, w - 1))}
                    className="p-1.5 rounded-lg text-slate-300 hover:bg-white/5"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="text-center">
                    <p className="text-xs font-bold text-white">
                      Semana {planWeekView} de {currentPlanObj.duration_weeks}
                    </p>
                    <p className="text-[10px] text-emerald-300">
                      Fase: {currentPlanObj.weeks[planWeekView - 1]?.phase}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPlanWeekView((w) => Math.min(currentPlanObj.duration_weeks, w + 1))
                    }
                    className="p-1.5 rounded-lg text-slate-300 hover:bg-white/5"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {currentPlanObj.weeks[planWeekView - 1]?.notes && (
                  <p className="text-[11px] text-amber-200 bg-amber-500/10 rounded-xl px-3 py-2">
                    {currentPlanObj.weeks[planWeekView - 1]?.notes}
                  </p>
                )}
              </div>

              {/* 3 Workouts of the Week */}
              {weekMatchedWorkouts.map((item) => {
                const slotDay =
                  WEEKDAY_NAMES[activePlan.trainingWeekdays[item.workout.day_index - 1] ?? 0];
                const segments = formatWorkoutWithPaces(item.workout, profile.ltPaceSecPerKm);
                return (
                  <div
                    key={item.workoutKey}
                    className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#FC4C02]">
                        Sesión {item.workout.day_index} · {slotDay}
                      </span>
                      <button
                        type="button"
                        onClick={() => onTogglePlanWorkout(item.workoutKey)}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          item.status === 'completed_strava'
                            ? 'bg-[#FC4C02]/20 text-[#FC4C02]'
                            : item.status === 'completed_manual'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-white/5 text-slate-400'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {item.status === 'completed_strava'
                          ? 'Cumplido (Strava)'
                          : item.status === 'completed_manual'
                            ? 'Hecho'
                            : 'Marcar hecho'}
                      </button>
                    </div>

                    <p className="text-sm font-semibold text-white">{item.workout.summary_es}</p>

                    <div className="space-y-1 rounded-2xl bg-[#0B0F17] p-2.5">
                      {segments.map((seg, i) => (
                        <p key={i} className="text-[11px] text-slate-300">
                          • {seg}
                        </p>
                      ))}
                    </div>

                    {item.matchedActivity && (
                      <button
                        type="button"
                        onClick={() => onSelectActivity(item.matchedActivity!)}
                        className="text-[11px] text-[#FC4C02] font-semibold"
                      >
                        Ver carrera vinculada: {item.matchedActivity.name} →
                      </button>
                    )}
                  </div>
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
          <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-3">
            <h2 className="text-sm font-bold text-white">Kilómetros semanales (últimas 6 sem.)</h2>
            {(() => {
              const maxKm = Math.max(10, ...progressStats.weeklyBars.map((b) => b.km));
              return (
                <div className="grid grid-cols-6 gap-2 items-end h-32 pt-4">
                  {progressStats.weeklyBars.map((b, i) => {
                    const hPct = Math.max(6, Math.round((b.km / maxKm) * 100));
                    return (
                      <div key={i} className="flex flex-col items-center gap-1 h-full justify-end">
                        <span className="text-[10px] font-semibold text-white">{b.km}</span>
                        <div className="w-full bg-white/5 rounded-t-lg h-20 flex items-end overflow-hidden">
                          <div
                            className="w-full bg-[#FC4C02] rounded-t-lg transition-all"
                            style={{ height: `${hPct}%` }}
                          />
                        </div>
                        <span className="text-[9px] text-slate-400">{b.label}</span>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          {/* Aerobic Efficiency Chart */}
          <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-2.5">
            <div>
              <h2 className="text-sm font-bold text-white">Eficiencia aeróbica (Ritmo vs. % HRR)</h2>
              <p className="text-[11px] text-slate-400">
                Índice velocidad / % HRR: cuanto más alto sube la línea, más rápido corres a las mismas pulsaciones.
              </p>
            </div>

            {effChart ? (
              <div className="rounded-2xl bg-[#0B0F17] p-3 border border-white/5">
                <svg viewBox={`0 0 ${effChart.w} ${effChart.h}`} className="w-full h-28">
                  <polyline
                    fill="none"
                    stroke="#38BDF8"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={effChart.polyline}
                  />
                  {effChart.coords.map((pt, i) => (
                    <circle key={i} cx={pt.x} cy={pt.y} r="3" fill="#7DD3FC" />
                  ))}
                </svg>
                <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                  <span>
                    Inicio: {formatPace(effChart.coords[0].paceSecPerKm)}/km ({effChart.coords[0].hrrPct}% HRR)
                  </span>
                  <span>
                    Última: {formatPace(effChart.coords[effChart.coords.length - 1].paceSecPerKm)}/km (
                    {effChart.coords[effChart.coords.length - 1].hrrPct}% HRR)
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                Necesitas al menos 2 carreras con pulso registrado para ver la tendencia de eficiencia.
              </p>
            )}
          </div>

          {/* Zone Distribution */}
          <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-2.5">
            <h2 className="text-sm font-bold text-white">Distribución de tiempo por zonas</h2>
            <div className="space-y-2">
              {progressStats.zoneMinutes.map((z) => {
                const pct =
                  progressStats.totalMinutes > 0
                    ? Math.round((z.minutes / progressStats.totalMinutes) * 100)
                    : 0;
                return (
                  <div key={z.id}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-300">{z.label}</span>
                      <span className="text-slate-400">
                        {z.minutes} min ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-white/5 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: z.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Activity Detail Bottom Sheet */}
      {selectedActivity && selectedAnalysis && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end justify-center"
          onClick={() => onSelectActivity(null)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl bg-[#131A26] border-t border-white/10 p-5 space-y-4 max-h-[85vh] overflow-y-auto safe-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span
                  className="inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full mb-1.5"
                  style={{
                    backgroundColor: `${selectedAnalysis.zoneColor}22`,
                    color: selectedAnalysis.zoneColor
                  }}
                >
                  {selectedAnalysis.zoneName}
                </span>
                <h3 className="text-lg font-bold text-white">{selectedActivity.name}</h3>
                <p className="text-xs text-slate-400">
                  {new Date(selectedActivity.start_date).toLocaleString('es-ES', {
                    dateStyle: 'medium',
                    timeStyle: 'short'
                  })}{' '}
                  · {selectedAnalysis.sessionType}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectActivity(null)}
                className="p-2 rounded-full bg-white/5 text-slate-300"
                aria-label="Cerrar detalle"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-2xl bg-[#0B0F17] p-3">
                <p className="text-[10px] text-slate-400">Distancia</p>
                <p className="text-base font-bold text-white">{selectedAnalysis.distanceKm} km</p>
              </div>
              <div className="rounded-2xl bg-[#0B0F17] p-3">
                <p className="text-[10px] text-slate-400">Tiempo</p>
                <p className="text-base font-bold text-white">
                  {formatDuration(selectedActivity.moving_time)}
                </p>
              </div>
              <div className="rounded-2xl bg-[#0B0F17] p-3">
                <p className="text-[10px] text-slate-400">Ritmo medio</p>
                <p className="text-base font-bold text-white">{selectedAnalysis.paceFormatted}</p>
              </div>
              <div className="rounded-2xl bg-[#0B0F17] p-3">
                <p className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Heart className="w-3 h-3 text-rose-400" /> FC media
                </p>
                <p className="text-base font-bold text-white">
                  {selectedActivity.average_heartrate
                    ? `${Math.round(selectedActivity.average_heartrate)} ppm`
                    : '—'}
                </p>
                {selectedAnalysis.hrrPct !== null && (
                  <p className="text-[10px] text-slate-400">{selectedAnalysis.hrrPct}% HRR</p>
                )}
              </div>
              <div className="rounded-2xl bg-[#0B0F17] p-3">
                <p className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Zap className="w-3 h-3 text-[#FC4C02]" /> Carga
                </p>
                <p className="text-base font-bold text-[#FC4C02]">
                  {selectedAnalysis.trainingLoad} u.a.
                </p>
                <p className="text-[10px] text-slate-400">RPE est. {selectedAnalysis.estimatedRpe}</p>
              </div>
              <div className="rounded-2xl bg-[#0B0F17] p-3">
                <p className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Mountain className="w-3 h-3 text-emerald-400" /> Desnivel / Kcal
                </p>
                <p className="text-base font-bold text-white">
                  +{Math.round(selectedActivity.total_elevation_gain)} m
                </p>
                <p className="text-[10px] text-slate-400">{selectedAnalysis.estimatedKcal} kcal</p>
              </div>
            </div>

            {selectedAnalysis.cadenceSpm && (
              <div className="flex items-center justify-between rounded-2xl bg-[#0B0F17] px-3.5 py-2.5 text-xs">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Timer className="w-3.5 h-3.5 text-sky-400" /> Cadencia media
                </span>
                <span className="font-semibold text-white">{selectedAnalysis.cadenceSpm} spm</span>
              </div>
            )}

            <div className="rounded-2xl bg-[#0B0F17] p-3.5 space-y-2 border border-white/5">
              <p className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#FC4C02]" /> Objetivo fisiológico
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                {selectedAnalysis.physiologicalTarget}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Feedback Science of Running
              </p>
              {selectedAnalysis.insights.map((tip, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 px-3.5 py-2.5 text-xs text-emerald-100 leading-relaxed"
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
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end justify-center"
          onClick={() => setShowManualModal(false)}
        >
          <form
            onSubmit={handleManualSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl bg-[#131A26] border-t border-white/10 p-5 space-y-3.5 safe-bottom"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Añadir carrera manual</h3>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="p-2 rounded-full bg-white/5 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Nombre de la sesión</label>
              <input
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Distancia (km)</label>
                <input
                  type="number"
                  step="0.1"
                  inputMode="decimal"
                  value={manualKm}
                  onChange={(e) => setManualKm(e.target.value)}
                  className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Duración (min)</label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={manualMin}
                  onChange={(e) => setManualMin(e.target.value)}
                  className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">FC media (ppm)</label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={manualHr}
                  onChange={(e) => setManualHr(e.target.value)}
                  className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Desnivel + (m)</label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={manualElev}
                  onChange={(e) => setManualElev(e.target.value)}
                  className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Fecha</label>
              <input
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-2xl bg-[#FC4C02] py-3 text-sm font-bold text-white active:scale-[0.99]"
            >
              Guardar y analizar
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
