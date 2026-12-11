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
  initialExerciseId?: string | null;
  onClearInitialExercise?: () => void;
  onUpdateCheckin: (patch: Partial<DailyLog>) => void;
}

export const StrengthTab: React.FC<StrengthTabProps> = ({
  selectedDate,
  dailyLog,
  dailyLogs,
  initialView,
  initialExerciseId,
  onClearInitialExercise,
  onUpdateCheckin
}) => {
  const uid = React.useId();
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

  React.useEffect(() => {
    if (!selectedStrength && !selectedMobility && !selectedInjury) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedInjury) setSelectedInjury(null);
        else {
          setSelectedStrength(null);
          setSelectedMobility(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedStrength, selectedMobility, selectedInjury]);

  // Rest timer state (seconds)
  const [timerDuration, setTimerDuration] = React.useState(120);
  const [timerLeft, setTimerLeft] = React.useState(120);
  const [timerRunning, setTimerRunning] = React.useState(false);

  React.useEffect(() => {
    if (initialView) setSubView(initialView);
  }, [initialView]);

  React.useEffect(() => {
    if (!initialExerciseId) return;
    const f = FUERZA.find((x) => x.id === initialExerciseId);
    if (f) {
      setSubView('strength');
      setImgIdx(0);
      setSelectedStrength(f);
      onClearInitialExercise?.();
      return;
    }
    const m = MOVILIDAD.find((x) => x.id === initialExerciseId);
    if (m) {
      setSubView('routine');
      setImgIdx(0);
      setSelectedMobility(m);
      onClearInitialExercise?.();
    }
  }, [initialExerciseId, onClearInitialExercise]);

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
      <div className="grid grid-cols-3 rounded-2xl bg-paper-2 p-1 border border-rule">
        <button
          type="button"
          onClick={() => setSubView('routine')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
            subView === 'routine' ? 'bg-ok text-ok-ink' : 'text-ink-2 hover:text-ink'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          Pre / Post
        </button>
        <button
          type="button"
          onClick={() => setSubView('strength')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
            subView === 'strength' ? 'bg-accent text-accent-ink' : 'text-ink-2 hover:text-ink'
          }`}
        >
          <Dumbbell className="w-3.5 h-3.5" aria-hidden="true" />
          Fuerza (18)
        </button>
        <button
          type="button"
          onClick={() => setSubView('injuries')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
            subView === 'injuries' ? 'bg-warn text-warn-ink' : 'text-ink-2 hover:text-ink'
          }`}
        >
          <HeartHandshake className="w-3.5 h-3.5" aria-hidden="true" />
          Lesiones (8)
        </button>
      </div>

      {/* VIEW 1: PRE / POST RUN ROUTINE */}
      {subView === 'routine' && (
        <div className="space-y-4">
          <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-ink">Rutina Pre-carrera (9 ejercicios)</h2>
                <p className="text-[11px] text-muted mt-0.5">
                  3 estiramientos dinámicos y 6 drills técnicos (~10 min)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUpdateCheckin({ preRoutineDone: !dailyLog.preRoutineDone })}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  dailyLog.preRoutineDone ? 'bg-ok-soft text-ok' : 'bg-paper-3 text-ink-2 hover:text-ink'
                }`}
              >
                {dailyLog.preRoutineDone ? 'Completada' : 'Marcar hecha'}
              </button>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-rule">
              {preExercises.map((ex) => {
                const checked = checkedMobility.includes(ex.id);
                return (
                  <div
                    key={ex.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-paper-3 px-3 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => toggleMobilityCheck(ex.id)}
                      className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                    >
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${checked ? 'text-ok' : 'text-muted'}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-semibold truncate ${
                            checked ? 'text-muted line-through' : 'text-ink'
                          }`}
                        >
                          {ex.name_es}
                        </p>
                        <p className="text-[11px] text-muted">
                          {ex.category === 'dynamic_stretch'
                            ? 'Estiramiento dinámico'
                            : 'Drill técnico'}{' '}
                          (<span className="num">{ex.dosage.reps || `${ex.dosage.duration_sec}s`}</span>)
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setImgIdx(0);
                        setSelectedMobility(ex);
                      }}
                      className="inline-flex items-center gap-0.5 text-xs font-semibold text-ok shrink-0 px-2 py-1 whitespace-nowrap"
                    >
                      Ver
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-ink">Recuperación Post-carrera (3)</h2>
                <p className="text-[11px] text-muted mt-0.5">
                  Estiramientos suaves al terminar la sesión
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUpdateCheckin({ postRoutineDone: !dailyLog.postRoutineDone })}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  dailyLog.postRoutineDone ? 'bg-ok-soft text-ok' : 'bg-paper-3 text-ink-2 hover:text-ink'
                }`}
              >
                {dailyLog.postRoutineDone ? 'Completada' : 'Marcar hecha'}
              </button>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-rule">
              {postExercises.map((ex) => {
                const checked = checkedMobility.includes(ex.id);
                return (
                  <div
                    key={ex.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-paper-3 px-3 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => toggleMobilityCheck(ex.id)}
                      className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                    >
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${checked ? 'text-ok' : 'text-muted'}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-semibold truncate ${
                            checked ? 'text-muted line-through' : 'text-ink'
                          }`}
                        >
                          {ex.name_es}
                        </p>
                        <p className="num text-[11px] text-muted">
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
                      className="inline-flex items-center gap-0.5 text-xs font-semibold text-ok shrink-0 px-2 py-1 whitespace-nowrap"
                    >
                      Ver
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* VIEW 2: STRENGTH (18 EXERCISES + REST TIMER) */}
      {subView === 'strength' && (
        <div className="space-y-4">
          <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-ink">Fuerza para corredores</h2>
                <p className="text-[11px] text-muted mt-0.5">
                  Últimos 7 días:{' '}
                  <strong className="num text-ink">{strengthSessionsLast7Days}/2</strong> sesiones
                  (mín. 6 sem. para adaptaciones)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUpdateCheckin({ strengthDone: !dailyLog.strengthDone })}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                  dailyLog.strengthDone
                    ? 'bg-ok text-ok-ink'
                    : 'bg-accent text-accent-ink hover:bg-accent-hover'
                }`}
              >
                {dailyLog.strengthDone ? 'Hoy hecha' : 'Registrar hoy'}
              </button>
            </div>

            {/* Built-in Rest Timer (2-3 min per planificacion_fuerza.json) */}
            <div className="rounded-xl bg-paper-3 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Timer className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                  <span className="text-xs text-muted">Descanso recomendado (2 a 3 min)</span>
                </div>
                <p className="num text-base font-bold text-ink shrink-0">
                  {formatClock(timerLeft)}
                </p>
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
                    className={`num flex-1 min-h-9 rounded-lg px-2 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      timerDuration === sec
                        ? 'bg-paper-2 text-ink border border-rule-strong'
                        : 'bg-paper-2 text-muted hover:text-ink'
                    }`}
                  >
                    {sec / 60}m
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setTimerRunning((r) => !r)}
                  className="min-h-9 min-w-9 flex items-center justify-center rounded-xl bg-accent px-2.5 text-accent-ink hover:bg-accent-hover transition-colors"
                  aria-label="Iniciar o pausar temporizador"
                >
                  {timerRunning ? (
                    <Pause className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Play className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setTimerLeft(timerDuration);
                  }}
                  className="min-h-9 min-w-9 flex items-center justify-center rounded-xl bg-paper-2 px-2.5 text-ink-2 hover:text-ink transition-colors"
                  aria-label="Reiniciar temporizador"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </section>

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
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  groupFilter === g.id
                    ? 'bg-accent text-accent-ink'
                    : 'bg-paper-2 text-ink-2 border border-rule hover:text-ink'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          {/* Exercise List */}
          <div className="space-y-2">
            {filteredStrength.map((ex, idx) => (
              <article
                key={ex.id}
                className="rounded-2xl bg-paper-2 p-3 border border-rule flex items-center gap-3"
              >
                {ex.images[0] && (
                  <img
                    src={toPublicImg(ex.images[0])}
                    alt={ex.name_es}
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    fetchPriority={idx === 0 ? 'high' : undefined}
                    className="w-14 h-14 rounded-xl object-cover bg-illustration shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink truncate">{ex.name_es}</p>
                  <p className="text-[11px] text-muted">
                    <span className="num">{ex.dosage.sets}</span> series,{' '}
                    <span className="num">{ex.dosage.reps}</span> reps
                  </p>
                  <p className="text-[11px] text-ok truncate mt-0.5">
                    {ex.muscles.slice(0, 3).join(', ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setImgIdx(0);
                    setSelectedStrength(ex);
                  }}
                  className="shrink-0 rounded-lg bg-paper-3 px-2.5 py-1.5 text-xs font-semibold text-accent whitespace-nowrap hover:text-accent-hover transition-colors"
                >
                  Ver
                </button>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* VIEW 3: PAIN CHECK-IN & INJURIES */}
      {subView === 'injuries' && (
        <div className="space-y-4">
          <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
            <h2 className="text-sm font-bold text-ink flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-warn shrink-0" aria-hidden="true" />
              Check-in dolor y fatiga hoy
            </h2>

            <div className="space-y-2.5 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-ink-2">Nivel de dolor (umbral alerta &gt; 3/10)</span>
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
                <div className="flex justify-between mb-1">
                  <span className="text-ink-2">Fatiga acumulada</span>
                  <span className="num font-bold text-info">{fatigueScore}/10</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="10"
                  value={fatigueScore}
                  onChange={(e) => onUpdateCheckin({ fatigueScore: Number(e.target.value) })}
                  aria-label="Fatiga acumulada"
                  className="w-full accent-info"
                />
              </div>

              <div>
                <span className="block text-muted mb-1.5">Zona de molestia (opcional)</span>
                <div className="flex flex-wrap gap-1.5">
                  {painAreas.map((area) => (
                    <button
                      key={area}
                      type="button"
                      onClick={() =>
                        onUpdateCheckin({ painArea: painArea === area ? '' : area })
                      }
                      className={`rounded-full px-2.5 py-1 text-[11px] capitalize whitespace-nowrap transition-colors ${
                        painArea === area
                          ? 'bg-warn text-warn-ink font-bold'
                          : 'bg-paper-3 text-ink-2 hover:text-ink'
                      }`}
                    >
                      {area}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {painScore > 3 && (
              <div className="flex items-start gap-2 rounded-xl bg-danger-soft border border-danger/35 p-3 text-xs text-danger">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong>Dolor superior a 3/10:</strong> según <em>Science of Running</em>,
                  detén los ejercicios o la carrera que disparen el dolor, reduce la carga y
                  prioriza los ejercicios preventivos recomendados abajo.
                </span>
              </div>
            )}
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-muted px-1">
              Guía de lesiones frecuentes (8)
            </h3>
            {matchingInjuries.map((inj, idx) => {
              const highlighted =
                painArea && inj.body_area.toLowerCase().includes(painArea.toLowerCase());
              return (
                <article
                  key={inj.id}
                  className={`rounded-2xl bg-paper-2 p-3 border flex items-center gap-3 ${
                    highlighted ? 'border-warn' : 'border-rule'
                  }`}
                >
                  {inj.images[0] && (
                    <img
                      src={toPublicImg(inj.images[0])}
                      alt={inj.name_es}
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      className="w-14 h-14 rounded-xl object-cover bg-illustration shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-ink truncate">{inj.name_es}</p>
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-paper-3 text-ink-2 shrink-0 whitespace-nowrap">
                        {inj.body_area}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted line-clamp-2 mt-0.5">{inj.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedInjury(inj)}
                    className="shrink-0 rounded-lg bg-paper-3 px-2.5 py-1.5 text-xs font-semibold text-warn whitespace-nowrap"
                  >
                    Ver
                  </button>
                </article>
              );
            })}
          </section>
        </div>
      )}

      {/* DETAIL SHEET: STRENGTH OR MOBILITY EXERCISE */}
      {(selectedStrength || selectedMobility) && (
        <div
          className="fixed inset-0 z-50 bg-scrim flex items-end justify-center"
          onClick={() => {
            setSelectedStrength(null);
            setSelectedMobility(null);
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${uid}-ex-title`}
        >
          {(() => {
            const item = selectedStrength || selectedMobility!;
            const images = item.images || [];
            const currentImg = images[imgIdx] || images[0];
            return (
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-t-3xl bg-paper-2 border-t border-rule-strong p-5 space-y-3.5 max-h-[88vh] overflow-y-auto safe-bottom"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 id={`${uid}-ex-title`} className="text-lg font-bold text-ink">
                      {item.name_es}
                    </h3>
                    <p className="text-xs text-ok mt-0.5">
                      {item.muscles.slice(0, 4).join(', ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStrength(null);
                      setSelectedMobility(null);
                    }}
                    aria-label="Cerrar ejercicio"
                    className="p-2 rounded-full bg-paper-3 text-ink-2 hover:text-ink shrink-0"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {currentImg && (
                  <div className="relative rounded-2xl bg-illustration overflow-hidden">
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
                          aria-label="Imagen anterior"
                          className="rounded-full bg-paper-2 p-1.5 text-ink"
                        >
                          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <span className="rounded-full bg-paper-2 px-2.5 py-0.5 text-[11px] font-semibold text-ink">
                          Paso{' '}
                          <span className="num">
                            {imgIdx + 1}/{images.length}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setImgIdx((i) => (i + 1) % images.length)}
                          aria-label="Imagen siguiente"
                          className="rounded-full bg-paper-2 p-1.5 text-ink"
                        >
                          <ChevronRight className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="rounded-xl bg-paper-3 p-3 text-xs space-y-1">
                  <p className="font-semibold text-accent">
                    Dosificación:{' '}
                    <span className="num">
                      {item.dosage.sets} series ×{' '}
                      {item.dosage.reps || `${(item as MobilityExercise).dosage.duration_sec} s`}
                      {'rest_sec' in item.dosage && item.dosage.rest_sec
                        ? ` (descanso ${item.dosage.rest_sec} s)`
                        : ''}
                    </span>
                  </p>
                  {item.dosage.notes && <p className="text-muted">{item.dosage.notes}</p>}
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-muted">Ejecución paso a paso</p>
                  {item.steps.map((st, idx) => (
                    <p key={idx} className="text-xs text-ink-2 leading-relaxed">
                      <span className="num text-accent font-bold">{idx + 1}. </span>
                      {st}
                    </p>
                  ))}
                </div>

                {selectedStrength && selectedStrength.common_mistakes.length > 0 && (
                  <div className="rounded-xl bg-warn-soft p-3 space-y-1">
                    <p className="text-xs font-semibold text-warn">Errores frecuentes</p>
                    {selectedStrength.common_mistakes.map((m, i) => (
                      <p key={i} className="text-xs text-ink-2">
                        {m}
                      </p>
                    ))}
                  </div>
                )}

                {selectedStrength && selectedStrength.progression_notes && (
                  <p className="text-xs text-muted">
                    <strong className="text-ink-2">Progresión:</strong>{' '}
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
          className="fixed inset-0 z-50 bg-scrim flex items-end justify-center"
          onClick={() => setSelectedInjury(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${uid}-inj-title`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl bg-paper-2 border-t border-rule-strong p-5 space-y-3.5 max-h-[88vh] overflow-y-auto safe-bottom"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 id={`${uid}-inj-title`} className="text-lg font-bold text-ink">
                  {selectedInjury.name_es}
                </h3>
                <span className="inline-block mt-1 text-[11px] px-2.5 py-0.5 rounded-full bg-warn-soft text-warn font-semibold">
                  Zona: {selectedInjury.body_area}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInjury(null)}
                aria-label="Cerrar lesión"
                className="p-2 rounded-full bg-paper-3 text-ink-2 hover:text-ink shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {selectedInjury.images[0] && (
              <div className="rounded-2xl bg-illustration overflow-hidden">
                <img
                  src={toPublicImg(selectedInjury.images[0])}
                  alt={selectedInjury.name_es}
                  className="w-full max-h-48 object-contain mx-auto"
                />
              </div>
            )}

            <p className="text-xs text-ink-2 leading-relaxed">{selectedInjury.description}</p>

            <div className="rounded-xl bg-paper-3 p-3 space-y-1">
              <p className="text-xs font-semibold text-ink">Síntomas clave</p>
              <ul className="space-y-1 text-xs text-muted list-disc pl-4">
                {selectedInjury.symptoms.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl bg-paper-3 p-3 space-y-1.5">
              <p className="text-xs font-semibold text-ok">Tratamiento y vuelta a correr</p>
              <ul className="space-y-1 text-xs text-ink-2 list-disc pl-4">
                {selectedInjury.treatment.slice(0, 3).map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
                {selectedInjury.return_to_run.slice(0, 2).map((r, i) => (
                  <li key={`r-${i}`} className="text-ok">
                    {r}
                  </li>
                ))}
              </ul>
            </div>

            {selectedInjury.red_flags.length > 0 && (
              <div className="rounded-xl bg-danger-soft border border-danger/35 p-3 space-y-1">
                <p className="text-xs font-semibold text-danger">Señales de alarma médica</p>
                <ul className="space-y-1 text-xs text-ink-2 list-disc pl-4">
                  {selectedInjury.red_flags.map((rf, i) => (
                    <li key={i}>{rf}</li>
                  ))}
                </ul>
              </div>
            )}

            {selectedInjury.recommended_exercises.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-ink-2">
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
                        className="rounded-xl bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent whitespace-nowrap"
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
