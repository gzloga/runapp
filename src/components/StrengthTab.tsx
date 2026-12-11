import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  HeartHandshake,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Timer,
  X
} from 'lucide-react';
import fuerzaRaw from '../data/knowledge/ejercicios_fuerza.json';
import movilidadRaw from '../data/knowledge/ejercicios_movilidad.json';
import lesionesRaw from '../data/knowledge/lesiones.json';
import type { DailyLog } from '../types';

interface ExerciseVariation {
  name_es?: string;
  level?: string;
  description?: string;
}

interface StrengthExercise {
  id: string;
  name_es: string;
  group: 'foot_ankle' | 'hip_knee' | 'core';
  muscles: string[];
  equipment: string[];
  prevents_injuries: string[];
  steps: string[];
  dosage: { sets: string; reps: string; rest_sec: string; notes?: string };
  common_mistakes: string[];
  variations: Array<string | ExerciseVariation>;
  progression_notes: string;
  images: string[];
}

interface MobilityExercise {
  id: string;
  name_es: string;
  category: 'dynamic_stretch' | 'drill' | 'recovery_stretch';
  muscles: string[];
  equipment: string[];
  when: 'pre_run' | 'post_run';
  steps: string[];
  dosage: { sets: number | string; reps?: string | null; duration_sec?: number | string | null; notes?: string };
  tips: string[];
  variations: Array<string | ExerciseVariation>;
  images: string[];
}

interface InjuryItem {
  id: string;
  name_es: string;
  body_area: string;
  description: string;
  symptoms: string[];
  risk_factors: string[];
  treatment: string[];
  return_to_run: string[];
  recommended_exercises: string[];
  red_flags: string[];
  images: string[];
}

const FUERZA = fuerzaRaw as unknown as StrengthExercise[];
const MOVILIDAD = movilidadRaw as unknown as MobilityExercise[];
const LESIONES = lesionesRaw as unknown as InjuryItem[];

function toPublicImg(rawPath: string): string {
  return `./${rawPath.replace(/^assets\//, '')}`;
}

interface StrengthTabProps {
  selectedDate: string;
  dailyLog: DailyLog;
  dailyLogs: Record<string, DailyLog>;
  initialView?: 'routine' | 'strength' | 'injuries';
  onUpdateCheckin: (patch: Partial<DailyLog>) => void;
}

export const StrengthTab: React.FC<StrengthTabProps> = ({
  selectedDate,
  dailyLog,
  dailyLogs,
  initialView,
  onUpdateCheckin
}) => {
  const [subView, setSubView] = React.useState<'routine' | 'strength' | 'injuries'>(
    initialView || 'routine'
  );
  const [groupFilter, setGroupFilter] = React.useState<'all' | 'foot_ankle' | 'hip_knee' | 'core'>(
    'all'
  );
  const [checkedMobility, setCheckedMobility] = React.useState<string[]>([]);
  const [selectedStrength, setSelectedStrength] = React.useState<StrengthExercise | null>(null);
  const [selectedMobility, setSelectedMobility] = React.useState<MobilityExercise | null>(null);
  const [selectedInjury, setSelectedInjury] = React.useState<InjuryItem | null>(null);
  const [imgIdx, setImgIdx] = React.useState(0);

  // Rest timer state (seconds)
  const [timerDuration, setTimerDuration] = React.useState(120);
  const [timerLeft, setTimerLeft] = React.useState(120);
  const [timerRunning, setTimerRunning] = React.useState(false);

  React.useEffect(() => {
    if (initialView) setSubView(initialView);
  }, [initialView]);

  React.useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const strengthSessionsLast7Days = React.useMemo(() => {
    const refMs = new Date(`${selectedDate}T12:00:00`).getTime();
    return Object.values(dailyLogs).filter((l) => {
      if (!l.strengthDone) return false;
      const t = new Date(`${l.date}T12:00:00`).getTime();
      const diff = (refMs - t) / 86400000;
      return diff >= 0 && diff < 7;
    }).length;
  }, [dailyLogs, selectedDate]);

  const preExercises = React.useMemo(
    () => MOVILIDAD.filter((m) => m.when === 'pre_run'),
    []
  );
  const postExercises = React.useMemo(
    () => MOVILIDAD.filter((m) => m.when === 'post_run'),
    []
  );

  const filteredStrength = React.useMemo(() => {
    if (groupFilter === 'all') return FUERZA;
    return FUERZA.filter((e) => e.group === groupFilter);
  }, [groupFilter]);

  const painScore = dailyLog.painScore ?? 0;
  const fatigueScore = dailyLog.fatigueScore ?? 3;
  const painArea = dailyLog.painArea || '';

  const matchingInjuries = React.useMemo(() => {
    if (!painArea) return LESIONES;
    const norm = painArea.toLowerCase();
    return [...LESIONES].sort((a, b) => {
      const aMatch = a.body_area.toLowerCase().includes(norm) ? 0 : 1;
      const bMatch = b.body_area.toLowerCase().includes(norm) ? 0 : 1;
      return aMatch - bMatch;
    });
  }, [painArea]);

  const toggleMobilityCheck = (id: string) => {
    setCheckedMobility((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const openExerciseById = (id: string) => {
    const f = FUERZA.find((x) => x.id === id);
    if (f) {
      setSelectedInjury(null);
      setImgIdx(0);
      setSelectedStrength(f);
      return;
    }
    const m = MOVILIDAD.find((x) => x.id === id);
    if (m) {
      setSelectedInjury(null);
      setImgIdx(0);
      setSelectedMobility(m);
    }
  };

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const painAreas = ['rodilla', 'tobillo', 'tibia', 'pie', 'cadera', 'isquiotibiales'];

  return (
    <div className="space-y-4">
      {/* Segmented Control */}
      <div className="grid grid-cols-3 rounded-2xl bg-[#131A26] p-1 border border-white/5">
        <button
          type="button"
          onClick={() => setSubView('routine')}
          className={`flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold transition-colors ${
            subView === 'routine' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          Pre / Post
        </button>
        <button
          type="button"
          onClick={() => setSubView('strength')}
          className={`flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold transition-colors ${
            subView === 'strength' ? 'bg-[#FC4C02] text-white' : 'text-slate-300'
          }`}
        >
          <Dumbbell className="w-3.5 h-3.5" />
          Fuerza (18)
        </button>
        <button
          type="button"
          onClick={() => setSubView('injuries')}
          className={`flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold transition-colors ${
            subView === 'injuries' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
          }`}
        >
          <HeartHandshake className="w-3.5 h-3.5" />
          Lesiones (8)
        </button>
      </div>

      {/* VIEW 1: PRE / POST RUN ROUTINE */}
      {subView === 'routine' && (
        <div className="space-y-4">
          <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-white">Rutina Pre-carrera (9 ejercicios)</h2>
                <p className="text-[11px] text-slate-400">
                  3 estiramientos dinámicos + 6 drills técnicos (~10 min)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUpdateCheckin({ preRoutineDone: !dailyLog.preRoutineDone })}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  dailyLog.preRoutineDone
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-white/5 text-slate-300'
                }`}
              >
                {dailyLog.preRoutineDone ? '✓ Completada' : 'Marcar hecha'}
              </button>
            </div>

            <div className="space-y-1.5 pt-1">
              {preExercises.map((ex) => {
                const checked = checkedMobility.includes(ex.id);
                return (
                  <div
                    key={ex.id}
                    className="flex items-center justify-between gap-2 rounded-2xl bg-[#0B0F17] px-3 py-2.5 border border-white/5"
                  >
                    <button
                      type="button"
                      onClick={() => toggleMobilityCheck(ex.id)}
                      className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                    >
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${
                          checked ? 'text-emerald-400' : 'text-slate-600'
                        }`}
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-semibold truncate ${
                            checked ? 'text-slate-400 line-through' : 'text-white'
                          }`}
                        >
                          {ex.name_es}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {ex.category === 'dynamic_stretch' ? 'Estiramiento dinámico' : 'Drill técnico'} ·{' '}
                          {ex.dosage.reps || `${ex.dosage.duration_sec}s`}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setImgIdx(0);
                        setSelectedMobility(ex);
                      }}
                      className="text-[11px] font-semibold text-emerald-400 shrink-0 px-2 py-1"
                    >
                      Ver →
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-white">Recuperación Post-carrera (3)</h2>
                <p className="text-[11px] text-slate-400">
                  Estiramientos suaves al terminar la sesión
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUpdateCheckin({ postRoutineDone: !dailyLog.postRoutineDone })}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold ${
                  dailyLog.postRoutineDone
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-white/5 text-slate-300'
                }`}
              >
                {dailyLog.postRoutineDone ? '✓ Completada' : 'Marcar hecha'}
              </button>
            </div>

            <div className="space-y-1.5 pt-1">
              {postExercises.map((ex) => {
                const checked = checkedMobility.includes(ex.id);
                return (
                  <div
                    key={ex.id}
                    className="flex items-center justify-between gap-2 rounded-2xl bg-[#0B0F17] px-3 py-2.5 border border-white/5"
                  >
                    <button
                      type="button"
                      onClick={() => toggleMobilityCheck(ex.id)}
                      className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                    >
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${
                          checked ? 'text-emerald-400' : 'text-slate-600'
                        }`}
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-semibold truncate ${
                            checked ? 'text-slate-400 line-through' : 'text-white'
                          }`}
                        >
                          {ex.name_es}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {ex.dosage.sets} × {ex.dosage.reps || `${ex.dosage.duration_sec}s`}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setImgIdx(0);
                        setSelectedMobility(ex);
                      }}
                      className="text-[11px] font-semibold text-emerald-400 shrink-0 px-2 py-1"
                    >
                      Ver →
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: STRENGTH (18 EXERCISES + REST TIMER) */}
      {subView === 'strength' && (
        <div className="space-y-4">
          <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-white">Fuerza para corredores</h2>
                <p className="text-[11px] text-slate-400">
                  Últimos 7 días: <strong className="text-white">{strengthSessionsLast7Days}/2</strong>{' '}
                  sesiones (mín. 6 sem. para adaptaciones)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUpdateCheckin({ strengthDone: !dailyLog.strengthDone })}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                  dailyLog.strengthDone
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-[#FC4C02] text-white'
                }`}
              >
                {dailyLog.strengthDone ? '✓ Hoy hecha' : 'Registrar hoy'}
              </button>
            </div>

            {/* Built-in Rest Timer (2-3 min per planificacion_fuerza.json) */}
            <div className="rounded-2xl bg-[#0B0F17] p-3 border border-white/5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Timer className="w-4 h-4 text-[#FC4C02]" />
                <div>
                  <p className="text-xs font-bold text-white">{formatClock(timerLeft)}</p>
                  <p className="text-[10px] text-slate-400">Descanso recomendado (2–3 min)</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {[120, 150, 180].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setTimerDuration(sec);
                      setTimerLeft(sec);
                    }}
                    className={`rounded-lg px-2 py-1 text-[10px] font-semibold ${
                      timerDuration === sec ? 'bg-white/15 text-white' : 'bg-white/5 text-slate-400'
                    }`}
                  >
                    {sec / 60}m
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setTimerRunning((r) => !r)}
                  className="rounded-xl bg-[#FC4C02] p-2 text-white"
                  aria-label="Iniciar o pausar temporizador"
                >
                  {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setTimerLeft(timerDuration);
                  }}
                  className="rounded-xl bg-white/10 p-2 text-slate-200"
                  aria-label="Reiniciar temporizador"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Group Filter Pills */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'all', label: 'Todos (18)' },
                { id: 'foot_ankle', label: 'Pie y tobillo (5)' },
                { id: 'hip_knee', label: 'Cadera y rodilla (9)' },
                { id: 'core', label: 'Core (4)' }
              ] as const
            ).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGroupFilter(g.id)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${
                  groupFilter === g.id
                    ? 'bg-[#FC4C02] text-white'
                    : 'bg-[#131A26] text-slate-300 border border-white/5'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          {/* Exercise List */}
          <div className="space-y-2">
            {filteredStrength.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => {
                  setImgIdx(0);
                  setSelectedStrength(ex);
                }}
                className="w-full text-left rounded-2xl bg-[#131A26] p-3 border border-white/5 hover:border-[#FC4C02]/40 flex items-center gap-3"
              >
                {ex.images[0] && (
                  <img
                    src={toPublicImg(ex.images[0])}
                    alt={ex.name_es}
                    loading="lazy"
                    className="w-14 h-14 rounded-xl object-cover bg-white shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white truncate">{ex.name_es}</p>
                  <p className="text-[11px] text-slate-400">
                    {ex.dosage.sets} series · {ex.dosage.reps} reps
                  </p>
                  <p className="text-[10px] text-emerald-300 truncate mt-0.5">
                    {ex.muscles.slice(0, 3).join(', ')}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* VIEW 3: PAIN CHECK-IN & INJURIES */}
      {subView === 'injuries' && (
        <div className="space-y-4">
          <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              Check-in Dolor y Fatiga hoy
            </h2>

            <div className="space-y-2 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-300">Nivel de dolor (umbral alerta &gt; 3/10)</span>
                  <span
                    className={`font-bold ${
                      painScore > 3 ? 'text-red-400' : 'text-emerald-400'
                    }`}
                  >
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
                <div className="flex justify-between mb-1">
                  <span className="text-slate-300">Fatiga acumulada</span>
                  <span className="font-bold text-sky-300">{fatigueScore}/10</span>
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

              <div>
                <span className="block text-slate-400 mb-1.5">Zona de molestia (opcional)</span>
                <div className="flex flex-wrap gap-1.5">
                  {painAreas.map((area) => (
                    <button
                      key={area}
                      type="button"
                      onClick={() =>
                        onUpdateCheckin({ painArea: painArea === area ? '' : area })
                      }
                      className={`rounded-full px-2.5 py-1 text-[11px] capitalize ${
                        painArea === area
                          ? 'bg-amber-400 text-slate-950 font-bold'
                          : 'bg-[#0B0F17] text-slate-300 border border-white/10'
                      }`}
                    >
                      {area}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {painScore > 3 && (
              <div className="flex items-start gap-2 rounded-2xl bg-red-500/15 border border-red-500/30 p-3 text-xs text-red-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                <span>
                  <strong>Dolor superior a 3/10:</strong> según <em>Science of Running</em>,
                  detén los ejercicios o la carrera que disparen el dolor, reduce la carga y
                  prioriza los ejercicios preventivos recomendados abajo.
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 px-1">
              Guía de lesiones frecuentes (8)
            </h3>
            {matchingInjuries.map((inj) => {
              const highlighted =
                painArea && inj.body_area.toLowerCase().includes(painArea.toLowerCase());
              return (
                <button
                  key={inj.id}
                  type="button"
                  onClick={() => setSelectedInjury(inj)}
                  className={`w-full text-left rounded-2xl bg-[#131A26] p-3 border flex items-center gap-3 ${
                    highlighted ? 'border-amber-400/60' : 'border-white/5'
                  }`}
                >
                  {inj.images[0] && (
                    <img
                      src={toPublicImg(inj.images[0])}
                      alt={inj.name_es}
                      loading="lazy"
                      className="w-14 h-14 rounded-xl object-cover bg-white shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-white truncate">{inj.name_es}</p>
                      <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-white/5 text-slate-300 shrink-0">
                        {inj.body_area}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">
                      {inj.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* DETAIL SHEET: STRENGTH OR MOBILITY EXERCISE */}
      {(selectedStrength || selectedMobility) && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center"
          onClick={() => {
            setSelectedStrength(null);
            setSelectedMobility(null);
          }}
        >
          {(() => {
            const item = selectedStrength || selectedMobility!;
            const images = item.images || [];
            const currentImg = images[imgIdx] || images[0];
            return (
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-t-3xl bg-[#131A26] border-t border-white/10 p-5 space-y-3.5 max-h-[88vh] overflow-y-auto safe-bottom"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold text-white">{item.name_es}</h3>
                    <p className="text-xs text-emerald-300">
                      {item.muscles.slice(0, 4).join(' · ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStrength(null);
                      setSelectedMobility(null);
                    }}
                    className="p-2 rounded-full bg-white/5 text-slate-300"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {currentImg && (
                  <div className="relative rounded-2xl bg-white overflow-hidden">
                    <img
                      src={toPublicImg(currentImg)}
                      alt={item.name_es}
                      className="w-full max-h-56 object-contain mx-auto"
                    />
                    {images.length > 1 && (
                      <div className="absolute inset-x-2 bottom-2 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() =>
                            setImgIdx((i) => (i - 1 + images.length) % images.length)
                          }
                          className="rounded-full bg-slate-900/80 p-1.5 text-white"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="rounded-full bg-slate-900/80 px-2.5 py-0.5 text-[10px] text-white">
                          Paso {imgIdx + 1}/{images.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => setImgIdx((i) => (i + 1) % images.length)}
                          className="rounded-full bg-slate-900/80 p-1.5 text-white"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="rounded-2xl bg-[#0B0F17] p-3 text-xs space-y-1">
                  <p className="font-semibold text-[#FC4C02]">
                    Dosificación: {item.dosage.sets} series ×{' '}
                    {item.dosage.reps || `${(item as MobilityExercise).dosage.duration_sec} s`}
                    {'rest_sec' in item.dosage && item.dosage.rest_sec
                      ? ` · Descanso ${item.dosage.rest_sec} s`
                      : ''}
                  </p>
                  {item.dosage.notes && <p className="text-slate-400">{item.dosage.notes}</p>}
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Ejecución paso a paso
                  </p>
                  {item.steps.map((st, idx) => (
                    <p key={idx} className="text-xs text-slate-200 leading-relaxed">
                      <span className="text-[#FC4C02] font-bold">{idx + 1}. </span>
                      {st}
                    </p>
                  ))}
                </div>

                {selectedStrength && selectedStrength.common_mistakes.length > 0 && (
                  <div className="rounded-2xl bg-amber-500/10 border border-amber-500/20 p-3 space-y-1">
                    <p className="text-xs font-semibold text-amber-300">Errores frecuentes</p>
                    {selectedStrength.common_mistakes.map((m, i) => (
                      <p key={i} className="text-xs text-amber-100">
                        • {m}
                      </p>
                    ))}
                  </div>
                )}

                {selectedStrength && selectedStrength.progression_notes && (
                  <p className="text-xs text-slate-400">
                    <strong className="text-slate-200">Progresión:</strong>{' '}
                    {selectedStrength.progression_notes}
                  </p>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* DETAIL SHEET: INJURY */}
      {selectedInjury && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center"
          onClick={() => setSelectedInjury(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl bg-[#131A26] border-t border-white/10 p-5 space-y-3.5 max-h-[88vh] overflow-y-auto safe-bottom"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 font-semibold">
                  {selectedInjury.body_area}
                </span>
                <h3 className="text-lg font-bold text-white mt-1">{selectedInjury.name_es}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInjury(null)}
                className="p-2 rounded-full bg-white/5 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedInjury.images[0] && (
              <div className="rounded-2xl bg-white overflow-hidden">
                <img
                  src={toPublicImg(selectedInjury.images[0])}
                  alt={selectedInjury.name_es}
                  className="w-full max-h-48 object-contain mx-auto"
                />
              </div>
            )}

            <p className="text-xs text-slate-300 leading-relaxed">{selectedInjury.description}</p>

            <div className="rounded-2xl bg-[#0B0F17] p-3 space-y-1">
              <p className="text-xs font-semibold text-white">Síntomas clave</p>
              {selectedInjury.symptoms.map((s, i) => (
                <p key={i} className="text-xs text-slate-400">
                  • {s}
                </p>
              ))}
            </div>

            <div className="rounded-2xl bg-[#0B0F17] p-3 space-y-1">
              <p className="text-xs font-semibold text-emerald-300">Tratamiento y vuelta a correr</p>
              {selectedInjury.treatment.slice(0, 3).map((t, i) => (
                <p key={i} className="text-xs text-slate-300">
                  • {t}
                </p>
              ))}
              {selectedInjury.return_to_run.slice(0, 2).map((r, i) => (
                <p key={i} className="text-xs text-emerald-200">
                  → {r}
                </p>
              ))}
            </div>

            {selectedInjury.red_flags.length > 0 && (
              <div className="rounded-2xl bg-red-500/15 border border-red-500/30 p-3 space-y-1">
                <p className="text-xs font-semibold text-red-300">Señales de alarma médica</p>
                {selectedInjury.red_flags.map((rf, i) => (
                  <p key={i} className="text-xs text-red-200">
                    • {rf}
                  </p>
                ))}
              </div>
            )}

            {selectedInjury.recommended_exercises.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-300">
                  Ejercicios recomendados (toca para abrir):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedInjury.recommended_exercises.map((exId) => {
                    const exName =
                      FUERZA.find((f) => f.id === exId)?.name_es ||
                      MOVILIDAD.find((m) => m.id === exId)?.name_es ||
                      exId;
                    return (
                      <button
                        key={exId}
                        type="button"
                        onClick={() => openExerciseById(exId)}
                        className="rounded-xl bg-[#FC4C02]/20 border border-[#FC4C02]/40 px-3 py-1.5 text-xs font-semibold text-[#FC4C02]"
                      >
                        {exName}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
