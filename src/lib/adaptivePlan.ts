import ejerciciosFuerzaRaw from '../data/knowledge/ejercicios_fuerza.json';
import ejerciciosMovilidadRaw from '../data/knowledge/ejercicios_movilidad.json';
import planificacionFuerzaRaw from '../data/knowledge/planificacion_fuerza.json';
import type {
  ActiveTrainingPlan,
  InferredRunnerLevel,
  RaceGoalDistance,
  StravaActivity,
  UserProfile
} from '../types';
import {
  formatWorkoutWithPaces,
  getPlanById,
  matchStravaToPlanWeek,
  type PlanWorkout
} from './plans';
import { analyzeActivity, estimateLtFromRace, formatPace } from './running';

interface ExerciseMeta {
  id: string;
  name_es: string;
  dosage?: { sets?: number | string; reps?: string | null; rest_sec?: string; duration_sec?: number | string | null };
}

const FUERZA_LIST = ejerciciosFuerzaRaw as ExerciseMeta[];
const MOVILIDAD_LIST = ejerciciosMovilidadRaw as ExerciseMeta[];
const PLANIFICACION_FUERZA = planificacionFuerzaRaw as {
  injury_prevention_and_rehab_mapping: Record<string, string[]>;
};

const FUERZA_BY_ID = new Map(FUERZA_LIST.map((e) => [e.id, e]));
const MOVILIDAD_BY_ID = new Map(MOVILIDAD_LIST.map((e) => [e.id, e]));

export interface ExerciseRef {
  id: string;
  name: string;
  dosageLabel: string;
}

function toExerciseRef(id: string): ExerciseRef | null {
  const f = FUERZA_BY_ID.get(id);
  if (f) {
    return {
      id: f.id,
      name: f.name_es,
      dosageLabel: `${f.dosage?.sets || '3'} × ${f.dosage?.reps || '10-12'}`
    };
  }
  const m = MOVILIDAD_BY_ID.get(id);
  if (m) {
    const repPart = m.dosage?.reps
      ? m.dosage.reps
      : m.dosage?.duration_sec
        ? `${m.dosage.duration_sec} s`
        : '15–20';
    return {
      id: m.id,
      name: m.name_es,
      dosageLabel: `${m.dosage?.sets || 1} × ${repPart}`
    };
  }
  return null;
}

export interface StravaFitnessInference {
  totalRunsAnalyzed: number;
  weeklyAvgKm: number;
  weeklyAvgRuns: number;
  longestRunKm: number;
  longestRunMin: number;
  estimatedLtPaceSecPerKm: number;
  avgCadenceSpm: number | null;
  easyRunsTooHardPct: number;
  meetsMinimumBase: boolean;
  isUsingDemoData: boolean;
  level: InferredRunnerLevel;
  levelLabelEs: string;
  adaptationTips: string[];
}

export function inferRunnerFitnessFromStrava(
  activities: StravaActivity[],
  profile: UserProfile,
  referenceDate: Date = new Date()
): StravaFitnessInference {
  const endMs = referenceDate.getTime();
  const window28Ms = 28 * 86400000;
  const recent = activities.filter((a) => {
    const t = new Date(a.start_date).getTime();
    return !Number.isNaN(t) && t >= endMs - window28Ms && t <= endMs;
  });

  const sample = recent.length >= 2 ? recent : activities;
  const isUsingDemoData =
    sample.length === 0 || sample.every((a) => a.source === 'demo');

  if (sample.length === 0) {
    return {
      totalRunsAnalyzed: 0,
      weeklyAvgKm: 0,
      weeklyAvgRuns: 0,
      longestRunKm: 0,
      longestRunMin: 0,
      estimatedLtPaceSecPerKm: profile.ltPaceSecPerKm || 300,
      avgCadenceSpm: null,
      easyRunsTooHardPct: 0,
      meetsMinimumBase: false,
      isUsingDemoData: true,
      level: 'starter',
      levelLabelEs: 'Iniciación (sin carreras previas)',
      adaptationTips: [
        'No hay carreras previas registradas: recomendamos empezar por base aeróbica suave (3 días/semana).'
      ]
    };
  }

  const timestamps = sample.map((a) => new Date(a.start_date).getTime()).filter((t) => !Number.isNaN(t));
  const minT = Math.min(...timestamps);
  const maxT = Math.max(...timestamps);
  const spanWeeks = Math.max(1, Math.min(4, Math.ceil((maxT - minT + 86400000) / (7 * 86400000))));

  const analyses = sample.map((a) => ({ act: a, analysis: analyzeActivity(a, profile) }));
  const totalKm = analyses.reduce((s, x) => s + x.analysis.distanceKm, 0);
  const weeklyAvgKm = Math.round((totalKm / spanWeeks) * 10) / 10;
  const weeklyAvgRuns = Math.round((sample.length / spanWeeks) * 10) / 10;
  const longestRunKm = Math.round(Math.max(...analyses.map((x) => x.analysis.distanceKm)) * 10) / 10;
  const longestRunMin = Math.max(...analyses.map((x) => x.analysis.movingTimeMin));

  // Estimate threshold pace from fastest sustained run >= 20 min or >= 4.5 km
  const sustained = analyses.filter(
    (x) => x.analysis.movingTimeMin >= 20 || x.analysis.distanceKm >= 4.5
  );
  let estimatedLtPaceSecPerKm = profile.ltPaceSecPerKm || 300;
  if (sustained.length > 0) {
    const fastest = [...sustained].sort(
      (a, b) => a.analysis.paceSecPerKm - b.analysis.paceSecPerKm
    )[0];
    if (fastest.analysis.hrrPct !== null && fastest.analysis.hrrPct <= 73) {
      // Easy run pace (~20% slower than LT)
      estimatedLtPaceSecPerKm = Math.round(fastest.analysis.paceSecPerKm / 1.2);
    } else {
      estimatedLtPaceSecPerKm = estimateLtFromRace(
        fastest.analysis.distanceKm,
        fastest.act.moving_time
      );
    }
    estimatedLtPaceSecPerKm = Math.max(180, Math.min(480, estimatedLtPaceSecPerKm));
  }

  const cadences = analyses
    .map((x) => x.analysis.cadenceSpm)
    .filter((c): c is number => c !== null && c > 100);
  const avgCadenceSpm =
    cadences.length > 0
      ? Math.round(cadences.reduce((s, c) => s + c, 0) / cadences.length)
      : null;

  const easyOrLong = analyses.filter(
    (x) =>
      x.analysis.sessionType === 'Carrera continua suave' ||
      x.analysis.sessionType === 'Tirada larga' ||
      /suave|easy|rodaje|base/i.test(x.act.name)
  );
  const easyTooHard = easyOrLong.filter(
    (x) => x.analysis.hrrPct !== null && x.analysis.hrrPct > 70
  );
  const easyRunsTooHardPct =
    easyOrLong.length > 0 ? Math.round((easyTooHard.length / easyOrLong.length) * 100) : 0;

  const meetsMinimumBase = weeklyAvgKm >= 11 && longestRunKm >= 5;

  let level: InferredRunnerLevel = 'starter';
  let levelLabelEs = 'Iniciación';
  if (weeklyAvgKm >= 38 && longestRunKm >= 16) {
    level = 'advanced';
    levelLabelEs = 'Avanzado';
  } else if (weeklyAvgKm >= 22 && longestRunKm >= 10) {
    level = 'intermediate';
    levelLabelEs = 'Intermedio';
  } else if (meetsMinimumBase) {
    level = 'beginner_base';
    levelLabelEs = 'Principiante con base';
  }

  const adaptationTips: string[] = [];
  if (!meetsMinimumBase) {
    adaptationTips.push(
      'Tu volumen actual está por debajo de la base mínima (2×3 km + 1×5 km/sem): priorizaremos progresión suave.'
    );
  }
  if (easyRunsTooHardPct >= 40) {
    adaptationTips.push(
      `El ${easyRunsTooHardPct} % de tus rodajes suaves superaron el 70 % de pulso: el plan frena el ritmo suave (${formatPace(estimatedLtPaceSecPerKm * 1.2)}+/km) para mejorar tu recuperación.`
    );
  }
  if (avgCadenceSpm !== null && avgCadenceSpm < 166) {
    adaptationTips.push(
      `Cadencia media de ${avgCadenceSpm} pasos/min: añadimos ejercicios técnicos (drills) y progresiones cortas para mejorar la zancada.`
    );
  }
  if (adaptationTips.length === 0) {
    adaptationTips.push(
      `Buen equilibrio de carga (${weeklyAvgKm} km/sem, tirada máx. ${longestRunKm} km): incluimos 2 días de fuerza para proteger tendones y economía de carrera.`
    );
  }

  return {
    totalRunsAnalyzed: sample.length,
    weeklyAvgKm,
    weeklyAvgRuns,
    longestRunKm,
    longestRunMin,
    estimatedLtPaceSecPerKm,
    avgCadenceSpm,
    easyRunsTooHardPct,
    meetsMinimumBase,
    isUsingDemoData,
    level,
    levelLabelEs,
    adaptationTips
  };
}

export interface PlanAndFrequencyRecommendation {
  goalDistance: RaceGoalDistance;
  recommendedPlanId: string;
  alternativePlanId?: string;
  recommendedDaysPerWeek: number;
  recommendedRangeText: string;
  reasonEs: string;
  readinessWarning: string | null;
}

export function recommendPlanAndFrequency(
  goalDistance: RaceGoalDistance,
  inference: StravaFitnessInference
): PlanAndFrequencyRecommendation {
  const { level, weeklyAvgKm, weeklyAvgRuns, longestRunKm } = inference;

  if (goalDistance === '5k') {
    const recPlan = level === 'intermediate' || level === 'advanced' ? 'beginner_10k' : 'beginner_5k';
    return {
      goalDistance,
      recommendedPlanId: recPlan,
      alternativePlanId: recPlan === 'beginner_10k' ? 'beginner_5k' : undefined,
      recommendedDaysPerWeek: 3,
      recommendedRangeText: '3 días/semana',
      reasonEs:
        level === 'starter' || level === 'beginner_base'
          ? 'Con tu historial actual, el programa de 12 semanas (caminar-correr o base 5K) consolida la resistencia con 3 días clave y 2 de fuerza.'
          : 'Ya completas 5 km con soltura: te recomendamos 3 días/semana (o subir a 10K si quieres seguir progresando).',
      readinessWarning: null
    };
  }

  if (goalDistance === '10k') {
    const isAdv = level === 'intermediate' || level === 'advanced';
    const recDays = isAdv && weeklyAvgRuns >= 3 ? 4 : 3;
    return {
      goalDistance,
      recommendedPlanId: isAdv ? 'advanced_10k' : 'beginner_10k',
      alternativePlanId: isAdv ? 'beginner_10k' : 'advanced_10k',
      recommendedDaysPerWeek: recDays,
      recommendedRangeText: isAdv ? '4 días/semana (3 clave + 1 suave)' : '3 días/semana',
      reasonEs: isAdv
        ? `Tu base en Strava (${weeklyAvgKm} km/sem) permite el plan avanzado de 24 semanas para mejorar marca con 4 salidas semanales.`
        : 'Para 10 km en tu nivel actual, el libro recomienda el plan de 12 semanas con 3 sesiones clave bien recuperadas.',
      readinessWarning:
        !inference.meetsMinimumBase
          ? 'Antes de empezar sesiones intensas de 10 km, completa al menos 2×3 km + 1×5 km suaves a la semana.'
          : null
    };
  }

  if (goalDistance === 'half_marathon') {
    const isAdv = level === 'advanced' || (level === 'intermediate' && weeklyAvgKm >= 30 && longestRunKm >= 14);
    const recDays = isAdv ? 5 : weeklyAvgRuns >= 3 ? 4 : 3;
    return {
      goalDistance,
      recommendedPlanId: isAdv ? 'advanced_half_marathon' : 'beginner_half_marathon',
      alternativePlanId: isAdv ? 'beginner_half_marathon' : 'advanced_half_marathon',
      recommendedDaysPerWeek: recDays,
      recommendedRangeText: isAdv ? '4–5 días/semana' : '3–4 días/semana',
      reasonEs: isAdv
        ? `Tu volumen (${weeklyAvgKm} km/sem) y tirada larga (${longestRunKm} km) encajan con el plan avanzado de 24 semanas y 1–2 rodajes suaves extra.`
        : 'El plan de Media Maratón de 12 semanas organiza 3 sesiones clave; si quieres sumar volumen suave sin fatiga, 4 días/semana es ideal.',
      readinessWarning:
        longestRunKm < 8
          ? `Tu tirada más larga reciente es de ${longestRunKm} km. Science of Running aconseja consolidar primero los 10 km antes de subir a media maratón.`
          : null
    };
  }

  // Marathon
  const isAdv = level === 'advanced' && weeklyAvgKm >= 40 && longestRunKm >= 20;
  const recDays = isAdv ? 5 : 4;
  return {
    goalDistance,
    recommendedPlanId: isAdv ? 'advanced_marathon' : 'beginner_marathon',
    alternativePlanId: isAdv ? 'beginner_marathon' : 'advanced_marathon',
    recommendedDaysPerWeek: recDays,
    recommendedRangeText: isAdv ? '5–6 días/semana' : '4 días/semana (3 clave + 1 suave)',
    reasonEs: isAdv
      ? `Con ${weeklyAvgKm} km/sem y tiradas de ${longestRunKm} km estás preparado para el bloque avanzado de 24 semanas.`
      : 'En maratón conviene añadir al menos 1 rodaje suave extra (4 días/semana) además de las 3 sesiones clave para asimilar la distancia.',
    readinessWarning:
      longestRunKm < 12
        ? `Tu tirada más larga actual es de ${longestRunKm} km: empezar directo un maratón eleva el riesgo de lesión. Valora hacer primero 12 semanas de 10 km o Media Maratón.`
        : null
  };
}

export function buildWeekdayAssignment(
  daysPerWeek: number,
  longRunWeekday: number
): {
  trainingWeekdays: [number, number, number];
  extraRunWeekdays: number[];
  strengthWeekdays: number[];
} {
  const safeDays = Math.max(3, Math.min(6, Math.round(daysPerWeek)));
  // Sunday (0) -> Tue (2), Thu (4), Sun (0); Saturday (6) -> Mon (1), Wed (3), Sat (6)
  const trainingWeekdays: [number, number, number] =
    longRunWeekday === 6 ? [1, 3, 6] : [2, 4, 0];

  // Strength placed on the 2 shorter key workout days (p. 179)
  const strengthWeekdays = [trainingWeekdays[0], trainingWeekdays[1]];

  // Extra easy runs avoid back-to-back fatigue after the long run
  const extraPool = longRunWeekday === 6 ? [5, 2, 4] : [6, 3, 5];
  const extraRunWeekdays = extraPool.slice(0, safeDays - 3);

  return { trainingWeekdays, extraRunWeekdays, strengthWeekdays };
}

function selectAdaptiveStrengthExercises(
  sessionSlot: 1 | 2,
  level: InferredRunnerLevel,
  painArea?: string
): ExerciseRef[] {
  const baseIds: string[] =
    sessionSlot === 1
      ? [
          'hip_hike', // GRF absorption
          'step_up', // Propulsion
          'heel_drop', // Both + Achilles/calf stiffness
          level === 'starter' ? 'foot_doming' : 'front_plank_with_rotation'
        ]
      : [
          'step_down', // GRF absorption
          'hip_extension', // Propulsion
          level === 'starter' || level === 'beginner_base' ? 'lunge' : 'single_leg_ball_squat', // Both
          'side_plank_with_rotation'
        ];

  const area = (painArea || '').toLowerCase();
  const map = PLANIFICACION_FUERZA.injury_prevention_and_rehab_mapping;
  let injuryPool: string[] = [];
  if (area.includes('rodilla')) injuryPool = map.patellofemoral_pain || [];
  else if (area.includes('tobillo')) injuryPool = map.ankle_sprains_and_chronic_instability || [];
  else if (area.includes('pie')) injuryPool = map.plantar_heel_pain || [];
  else if (area.includes('cadera')) injuryPool = map.iliotibial_band_pain || [];
  else if (area.includes('isquio')) injuryPool = map.hamstring_tendinopathy || [];
  else if (area.includes('tibia')) injuryPool = map.achilles_tendinopathy || [];

  const finalIds = [...baseIds];
  if (injuryPool.length > 0) {
    const validInjuryIds = injuryPool.filter((id) => FUERZA_BY_ID.has(id));
    if (validInjuryIds[0] && !finalIds.includes(validInjuryIds[0])) {
      finalIds[0] = validInjuryIds[0];
    }
    if (validInjuryIds[1] && !finalIds.includes(validInjuryIds[1])) {
      finalIds[2] = validInjuryIds[1];
    }
  }

  return finalIds.map(toExerciseRef).filter((x): x is ExerciseRef => x !== null);
}

function selectPreRunMobilityAndDrills(
  kind: 'key' | 'extra_easy' | 'rest',
  inference: StravaFitnessInference
): ExerciseRef[] {
  if (kind === 'rest') {
    return ['forward_leg_swing', 'side_leg_swing', 'tfl_ball_release']
      .map(toExerciseRef)
      .filter((x): x is ExerciseRef => x !== null);
  }
  const stretchIds = ['forward_leg_swing', 'side_leg_swing', 'calf_stretch'];
  if (kind === 'extra_easy') {
    return stretchIds.map(toExerciseRef).filter((x): x is ExerciseRef => x !== null);
  }
  const needsTechnique =
    inference.avgCadenceSpm !== null && inference.avgCadenceSpm < 166;
  const drillIds =
    inference.level === 'intermediate' || inference.level === 'advanced' || needsTechnique
      ? ['running_as', 'running_bs', 'running_cs', 'strides', 'carioca']
      : ['running_as', 'running_bs', 'strides'];
  return [...stretchIds, ...drillIds]
    .map(toExerciseRef)
    .filter((x): x is ExerciseRef => x !== null);
}

function selectPostRunStretches(): ExerciseRef[] {
  return ['modified_pigeon', 'tfl_ball_release', 'piriformis_ball_release']
    .map(toExerciseRef)
    .filter((x): x is ExerciseRef => x !== null);
}

export interface SessionExplanation {
  objective: string;
  whyThisWay: string;
  keyCue: string;
  strengthWhy?: string;
  routineWhy?: string;
}

export function explainScheduledSession(
  role: 'key_run' | 'long_run' | 'extra_easy' | 'rest',
  workout: PlanWorkout | undefined,
  phase: string,
  hasStrength: boolean,
  extraIndex: number,
  painArea?: string
): SessionExplanation {
  const summary = (workout?.summary_es || '').toLowerCase();
  const type = workout?.type || '';
  const hasStrides = summary.includes('strides') || summary.includes('sprints') || summary.includes('progres');
  const hasVo2OrFastIntervals =
    summary.includes('vo2') ||
    summary.includes('3km') ||
    summary.includes('5km') ||
    summary.includes('1500m') ||
    summary.includes('800m') ||
    summary.includes('ac');
  const hasTempoOrLt =
    summary.includes('lt') ||
    summary.includes('tempo') ||
    summary.includes('hmp') ||
    summary.includes('mp') ||
    summary.includes('10km');

  let objective = '';
  let whyThisWay = '';
  let keyCue = '';

  if (role === 'rest') {
    objective = 'Asimilar las cargas de carrera y fuerza sin añadir impacto a las articulaciones.';
    whyThisWay =
      'Las adaptaciones musculares, tendinosas y cardiovasculares ocurren cuando descansas, no mientras corres. Dejar al menos 1 día suave o libre entre sesiones clave evita el sobreentrenamiento y consolida lo trabajado.';
    keyCue = 'Si te sientes rígido, haz 5–10 minutos de movilidad suave y prioriza dormir bien.';
  } else if (role === 'extra_easy') {
    const isHalf = extraIndex === 0;
    objective = isHalf
      ? 'Sumar volumen aeróbico suave (hasta el 50 % de tu tirada larga) mejorando capilarización y eficiencia.'
      : 'Favorecer la recuperación activa y acumular kilómetros sin fatiga residual (máx. 33 % de la tirada larga).';
    whyThisWay =
      'Según Science of Running, repartir el kilometraje extra en rodajes cortos y cómodos genera mucho menos estrés articular que alargar demasiado pocas salidas. Limitarlo al 50 % o 33 % de tu tirada larga protege tu recuperación para los días clave.';
    keyCue = 'Mantente en zona suave (≤ 70 % de reserva cardiaca): debes poder hablar con frases completas.';
  } else if (role === 'long_run' || type === 'long_run') {
    objective =
      'Desarrollar resistencia específica, capilares, mitocondrias y confianza mental para la distancia objetivo.';
    whyThisWay =
      'Al mantener un esfuerzo aeróbico prolongado enseñamos al músculo a usar mejor las grasas como energía y fortalecemos tendones y estructura para sostener buena técnica incluso con fatiga.';
    keyCue =
      'Empieza tranquilo y controla el pulso; si supera 90 minutos, hidrátate según sed y toma 30–60 g de carbohidratos por hora.';
  } else if (type === 'walk_run') {
    objective =
      'Adaptar progresivamente tendones, huesos y corazón al impacto de correr sin sobrecargar el cuerpo.';
    whyThisWay =
      'Alternar tramos breves de carrera con caminata permite sumar tiempo en movimiento mientras el tejido conectivo se refuerza sin llegar a la fatiga técnica que provoca lesiones.';
    keyCue = 'Mantén una postura erguida y aterrizaje suave incluso en los minutos corriendo.';
  } else if (type === 'hill_training') {
    objective =
      'Desarrollar potencia muscular (glúteos, gemelos e isquios en subida), mejorar la técnica y elevar la capacidad cardiovascular.';
    whyThisWay =
      'Correr cuesta arriba exige más fuerza propulsiva con menor impacto de frenado sobre las rodillas que el llano rápido, mientras que bajar caminando recupera el pulso para repetir con calidad.';
    keyCue = 'Guíate por el esfuerzo percibido y no por el ritmo del GPS; acorta ligeramente el paso al subir.';
  } else if (type === 'interval_training') {
    if (hasStrides && !hasVo2OrFastIntervals) {
      objective =
        'Activar el sistema neuromuscular, mejorar la cadencia y pulir la economía de carrera con baja fatiga.';
      whyThisWay =
        'Las repeticiones cortas de 15–30 segundos con recuperación completa caminando reclutan fibras rápidas y mejoran la coordinación sin acumular ácido láctico ni desgaste excesivo.';
      keyCue = 'Corre rápido pero relajado, sin tensionar hombros ni forzar una zancada demasiado larga.';
    } else if (hasVo2OrFastIntervals) {
      objective =
        'Aumentar el consumo máximo de oxígeno (VO₂ máx), la potencia del corazón y tu velocidad en carrera.';
      whyThisWay =
        'Fraccionar esfuerzos intensos con pausas caminando o al trote permite pasar varios minutos cerca de tu capacidad aeróbica máxima sin que la técnica colapse como ocurriría en un esfuerzo continuo.';
      keyCue = 'Busca un ritmo estable en todas las repeticiones; si te hundes al final, saliste demasiado rápido.';
    } else {
      objective =
        'Mejorar la tolerancia a esfuerzos rápidos y la capacidad de mantener buena técnica bajo intensidad.';
      whyThisWay =
        'Combinar bloques de trabajo con recuperaciones controladas estimula adaptaciones rápidas manteniendo la calidad de cada tramo.';
      keyCue = 'Respeta los tiempos de recuperación indicados para completar todas las series con soltura.';
    }
  } else if (type === 'fast_continuous_run' || hasTempoOrLt) {
    objective =
      'Elevar tu ritmo umbral para sostener velocidades más rápidas durante más tiempo sin acumular fatiga brusca.';
    whyThisWay =
      'Entrenar de forma continua a una intensidad "cómodamente dura" enseña al organismo a reciclar el lactato como combustible mientras corres, retrasando la aparición del muro o el jadeo.';
    keyCue = 'Sensación controlada y firme: rápido, pero sin llegar a respirar de forma agónica.';
  } else if (type === 'activation') {
    objective =
      'Mantener el tono muscular y activar las piernas en fase de afinamiento sin generar fatiga.';
    whyThisWay =
      'En los últimos días antes de competir reducimos el volumen total pero conservamos pequeños toques vivos para llegar frescos y con buenas sensaciones.';
    keyCue = 'Termina con sensación de haber podido hacer mucho más.';
  } else if (type === 'race') {
    objective =
      'Competir o evaluar tu estado de forma real aplicando el ritmo y la estrategia trabajados durante el ciclo.';
    whyThisWay =
      'Toda la progresión previa (base, soporte, específica y afinamiento) culmina aquí para expresar tu mejor rendimiento con frescura.';
    keyCue = 'Sal conservador en el primer tercio, mantén ritmo estable en el medio y aprieta al final si queda energía.';
  } else {
    objective =
      `Construir base aeróbica sólida (${phase}) mejorando capilares, mitocondrias y recuperación activa.`;
    whyThisWay =
      'Correr suave mantiene el estímulo aeróbico permitiendo que tu cuerpo llegue descansado y con fuerza a las sesiones clave de la semana.';
    keyCue = 'Si dudas, ve un punto más lento: lo importante es terminar fresco y con buena técnica.';
  }

  let strengthWhy: string | undefined;
  if (hasStrength) {
    const baseStrength =
      'Colocamos la fuerza en los días clave cortos (en lugar de los días suaves) para que tus días de descanso sigan siendo realmente recuperadores. Combinamos ejercicios de absorción de impacto (frenado al aterrizar) y propulsión para dar rigidez elástica a tus tendones y reducir lesiones.';
    strengthWhy = painArea
      ? `${baseStrength} Además, hemos adaptado 2 ejercicios específicamente para proteger tu zona sensible (${painArea}); recuerda parar si el dolor pasa de 3/10.`
      : baseStrength;
  }

  let routineWhy: string | undefined;
  if (role !== 'rest') {
    routineWhy =
      role === 'extra_easy'
        ? 'Antes de correr: estiramientos dinámicos para lubricar articulaciones sin perder tensión elástica. Después: estiramientos suaves de 30 s.'
        : 'Antes de correr: movilidad dinámica y ejercicios técnicos (reducen hasta un 50 % el riesgo de lesión por sobreuso). Después: estiramientos estáticos para relajar la musculatura.';
  }

  return {
    objective,
    whyThisWay,
    keyCue,
    strengthWhy,
    routineWhy
  };
}

export interface AdaptiveDayScheduleItem {
  weekday: number; // 0..6
  weekdayLabel: string;
  role: 'key_run' | 'long_run' | 'extra_easy' | 'rest';
  roleLabel: string;
  workout?: PlanWorkout;
  workoutKey?: string;
  paceLines: string[];
  extraRunRuleNote?: string;
  explanation: SessionExplanation;
  hasStrength: boolean;
  strengthExercises: ExerciseRef[];
  preRunExercises: ExerciseRef[];
  postRunExercises: ExerciseRef[];
  status: 'completed_strava' | 'completed_manual' | 'pending';
  matchedActivity?: StravaActivity;
}

const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Lun..Dom
const WEEKDAY_FULL = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

function estimateLongRunMinutes(workout: PlanWorkout | undefined, ltSec: number): number {
  if (!workout) return 50;
  let totalMin = 0;
  for (const seg of workout.segments || []) {
    if (seg.duration_min) totalMin += seg.duration_min;
    else if (seg.distance_km) totalMin += (seg.distance_km * ltSec * 1.2) / 60;
  }
  return Math.max(30, Math.round(totalMin));
}

export function buildAdaptiveWeekSchedule(
  activePlan: ActiveTrainingPlan,
  weekNumber: number,
  profile: UserProfile,
  activities: StravaActivity[],
  painArea?: string
): AdaptiveDayScheduleItem[] {
  const plan = getPlanById(activePlan.planId);
  const weekObj = plan?.weeks[weekNumber - 1];
  const inference = inferRunnerFitnessFromStrava(activities, profile);
  const matches = matchStravaToPlanWeek(activePlan, weekNumber, activities, profile);

  const keyDays = activePlan.trainingWeekdays;
  const extraDays = activePlan.extraRunWeekdays || [];
  const strengthDays = activePlan.strengthWeekdays || [keyDays[0], keyDays[1]];

  const longRunWorkout = weekObj?.workouts.find((w) => w.day_index === 3);
  const longRunMin = estimateLongRunMinutes(longRunWorkout, profile.ltPaceSecPerKm);
  const halfCapMin = Math.max(15, Math.min(45, Math.round(longRunMin * 0.5)));
  const thirdCapMin = Math.max(15, Math.min(35, Math.round(longRunMin * 0.33)));
  const easyPaceText = `${formatPace((profile.ltPaceSecPerKm || 300) * 1.2)}+/km`;

  return WEEKDAY_ORDER.map((wd) => {
    const keyIdx = keyDays.indexOf(wd);
    const hasStrength = strengthDays.includes(wd);
    const strengthSlot: 1 | 2 = wd === strengthDays[0] ? 1 : 2;
    const strengthExercises = hasStrength
      ? selectAdaptiveStrengthExercises(strengthSlot, activePlan.inferredLevel || inference.level, painArea)
      : [];

    if (keyIdx !== -1 && weekObj) {
      const match = matches[keyIdx];
      const isLong = keyIdx === 2 || match?.workout.type === 'long_run';
      const role: AdaptiveDayScheduleItem['role'] = isLong ? 'long_run' : 'key_run';
      return {
        weekday: wd,
        weekdayLabel: WEEKDAY_FULL[wd],
        role,
        roleLabel: isLong
          ? 'Tirada larga'
          : hasStrength
            ? 'Sesión clave + Fuerza'
            : 'Sesión clave',
        workout: match?.workout,
        workoutKey: match?.workoutKey,
        paceLines: match ? formatWorkoutWithPaces(match.workout, profile.ltPaceSecPerKm) : [],
        explanation: explainScheduledSession(
          role,
          match?.workout,
          weekObj.phase,
          hasStrength,
          0,
          painArea
        ),
        hasStrength,
        strengthExercises,
        preRunExercises: selectPreRunMobilityAndDrills('key', inference),
        postRunExercises: selectPostRunStretches(),
        status: match?.status || 'pending',
        matchedActivity: match?.matchedActivity
      };
    }

    const extraIdx = extraDays.indexOf(wd);
    if (extraIdx !== -1) {
      const capMin = extraIdx === 0 ? halfCapMin : thirdCapMin;
      const capPct = extraIdx === 0 ? '≤ 50 %' : '≤ 33 %';
      const extraKey = `w${weekNumber}-extra-${wd}`;
      const manualDone = activePlan.completedKeys.includes(extraKey);
      return {
        weekday: wd,
        weekdayLabel: WEEKDAY_FULL[wd],
        role: 'extra_easy',
        roleLabel: `Rodaje suave extra (${capPct} tirada)`,
        workoutKey: extraKey,
        paceLines: [
          `Correr ${capMin} min a ritmo suave (${easyPaceText}) · pulso ≤ 70 % reserva cardiaca`
        ],
        extraRunRuleNote:
          extraIdx === 0
            ? '2.ª carrera más larga limitada al 50 % de tu tirada larga para recuperar sin lesionarte.'
            : 'Rodaje corto limitado al 33 % de tu tirada larga para sumar base sin fatiga.',
        explanation: explainScheduledSession(
          'extra_easy',
          undefined,
          weekObj?.phase || 'Base',
          hasStrength,
          extraIdx,
          painArea
        ),
        hasStrength,
        strengthExercises,
        preRunExercises: selectPreRunMobilityAndDrills('extra_easy', inference),
        postRunExercises: selectPostRunStretches(),
        status: manualDone ? 'completed_manual' : 'pending'
      };
    }

    return {
      weekday: wd,
      weekdayLabel: WEEKDAY_FULL[wd],
      role: 'rest',
      roleLabel: 'Descanso / Movilidad activa',
      paceLines: [],
      explanation: explainScheduledSession(
        'rest',
        undefined,
        weekObj?.phase || 'Base',
        hasStrength,
        0,
        painArea
      ),
      hasStrength,
      strengthExercises,
      preRunExercises: selectPreRunMobilityAndDrills('rest', inference),
      postRunExercises: [],
      status: 'pending'
    };
  });
}

export function getAdaptiveDayPlan(
  activePlan: ActiveTrainingPlan | null,
  dateStr: string,
  profile: UserProfile,
  activities: StravaActivity[],
  painArea?: string
): {
  planName: string;
  weekNumber: number;
  phase: string;
  day: AdaptiveDayScheduleItem;
} | null {
  if (!activePlan) return null;
  const plan = getPlanById(activePlan.planId);
  if (!plan) return null;

  const [sy, sm, sd] = activePlan.startDate.split('-').map(Number);
  const [ty, tm, td] = dateStr.split('-').map(Number);
  const start = new Date(sy, sm - 1, sd);
  const target = new Date(ty, tm - 1, td);
  const diffDays = Math.floor((target.getTime() - start.getTime()) / 86400000);
  const weekNumber =
    diffDays < 0 ? 1 : Math.min(plan.duration_weeks, Math.floor(diffDays / 7) + 1);
  const phase = plan.weeks[weekNumber - 1]?.phase || 'Base';

  const schedule = buildAdaptiveWeekSchedule(activePlan, weekNumber, profile, activities, painArea);
  const wd = target.getDay();
  const day = schedule.find((d) => d.weekday === wd) || schedule[0];

  return {
    planName: plan.name_es,
    weekNumber,
    phase,
    day
  };
}
