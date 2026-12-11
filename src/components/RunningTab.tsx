import React from 'react';
import {
  Activity,
  AlertTriangle,
  Heart,
  Mountain,
  Plus,
  RefreshCw,
  Timer,
  X,
  Zap
} from 'lucide-react';
import type { StravaActivity, StravaConfig, UserProfile } from '../types';
import {
  analyzeActivity,
  analyzeWeeklyLoad,
  formatDuration
} from '../lib/running';

interface RunningTabProps {
  profile: UserProfile;
  strava: StravaConfig;
  activities: StravaActivity[];
  syncing: boolean;
  syncError: string | null;
  onSyncStrava: () => void;
  onConnectOAuth: () => void;
  onAddManualActivity: (activity: StravaActivity) => void;
  selectedActivity: StravaActivity | null;
  onSelectActivity: (activity: StravaActivity | null) => void;
  onGoToProfile: () => void;
}

export const RunningTab: React.FC<RunningTabProps> = ({
  profile,
  strava,
  activities,
  syncing,
  syncError,
  onSyncStrava,
  onConnectOAuth,
  onAddManualActivity,
  selectedActivity,
  onSelectActivity,
  onGoToProfile
}) => {
  const [showManualModal, setShowManualModal] = React.useState(false);
  const [manualName, setManualName] = React.useState('Rodaje suave');
  const [manualKm, setManualKm] = React.useState('8.0');
  const [manualMin, setManualMin] = React.useState('45');
  const [manualHr, setManualHr] = React.useState('142');
  const [manualElev, setManualElev] = React.useState('40');
  const [manualDate, setManualDate] = React.useState(() => new Date().toISOString().slice(0, 10));

  const sortedActivities = React.useMemo(
    () => [...activities].sort((a, b) => b.start_date.localeCompare(a.start_date)),
    [activities]
  );

  const weekly = React.useMemo(
    () => analyzeWeeklyLoad(activities, profile),
    [activities, profile]
  );

  const selectedAnalysis = selectedActivity ? analyzeActivity(selectedActivity, profile) : null;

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

  return (
    <div className="space-y-4">
      {/* Strava Sync Header */}
      <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full bg-[#FC4C02]" />
              <h2 className="text-sm font-bold text-white">
                {strava.mode === 'demo' ? 'Strava (Modo Demo)' : `Strava · ${strava.athleteName || 'Conectado'}`}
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

      {/* Weekly Load Comparison */}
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

      {/* Activities List */}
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
