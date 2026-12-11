import type { StravaActivity, UserProfile } from '../types';

export interface HRZone {
  id: string;
  label: string;
  minPct: number;
  maxPct: number;
  minBpm: number;
  maxBpm: number;
  benefit: string;
  color: string;
}

export interface HRZonesResult {
  mhr: number;
  rhr: number;
  hrr: number;
  zones: HRZone[];
}

export function calculateHRZones(age: number, rhr: number, customMhr?: number): HRZonesResult {
  const mhr = customMhr && customMhr > 120 ? Math.round(customMhr) : Math.round(220 - age);
  const safeRhr = Math.max(35, Math.min(mhr - 30, Math.round(rhr)));
  const hrr = mhr - safeRhr;
  const toBpm = (pct: number) => Math.round(hrr * (pct / 100) + safeRhr);

  const zones: HRZone[] = [
    {
      id: 'Z1',
      label: 'Recuperación',
      minPct: 50,
      maxPct: 60,
      minBpm: toBpm(50),
      maxBpm: toBpm(60),
      benefit: 'Favorece la recuperación y salud general',
      color: 'var(--color-zone-1)'
    },
    {
      id: 'Z2',
      label: 'Suave / Base',
      minPct: 60,
      maxPct: 70,
      minBpm: toBpm(60),
      maxBpm: toBpm(70),
      benefit: 'Resistencia aeróbica, capilarización y oxidación de grasas',
      color: 'var(--color-zone-2)'
    },
    {
      id: 'Z3',
      label: 'Moderado / Sostenido',
      minPct: 70,
      maxPct: 80,
      minBpm: toBpm(70),
      maxBpm: toBpm(80),
      benefit: 'Aumenta la capacidad aeróbica y ritmo sostenido',
      color: 'var(--color-zone-3)'
    },
    {
      id: 'Z4',
      label: 'Umbral / Anaeróbico',
      minPct: 80,
      maxPct: 90,
      minBpm: toBpm(80),
      maxBpm: toBpm(90),
      benefit: 'Eleva el umbral de lactato y capacidad anaeróbica',
      color: 'var(--color-zone-4)'
    },
    {
      id: 'Z5',
      label: 'VO₂ máx / Velocidad',
      minPct: 90,
      maxPct: 100,
      minBpm: toBpm(90),
      maxBpm: mhr,
      benefit: 'Potencia aeróbica máxima y velocidad punta',
      color: 'var(--color-zone-5)'
    }
  ];

  return { mhr, rhr: safeRhr, hrr, zones };
}

export function formatPace(secPerKm: number): string {
  if (!Number.isFinite(secPerKm) || secPerKm <= 0) return '--:--';
  const rounded = Math.round(secPerKm);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0m';
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

export function estimateLtFrom30MinTest(distanceKm: number): number {
  if (distanceKm <= 0) return 300;
  return Math.round((30 * 60) / distanceKm);
}

export function estimateLtFromRace(distanceKm: number, timeSec: number): number {
  if (distanceKm <= 0 || timeSec <= 0) return 300;
  const racePace = timeSec / distanceKm;
  // Approximate relation from zonas_intensidad.json: 10K is slightly faster than LT (~0.97-0.98 * LT)
  if (distanceKm <= 5.5) return Math.round(racePace * 1.05);
  if (distanceKm <= 11) return Math.round(racePace * 1.02);
  if (distanceKm <= 22) return Math.round(racePace * 0.96);
  return Math.round(racePace * 0.9);
}

export interface PaceZoneTarget {
  id: string;
  name: string;
  paceFormatted: string;
  minSecPerKm: number;
  maxSecPerKm: number;
  rpe: string;
  description: string;
}

export function calculatePaceZones(ltPaceSecPerKm: number): PaceZoneTarget[] {
  const lt = Math.max(160, Math.min(540, ltPaceSecPerKm));
  return [
    {
      id: 'E',
      name: 'Ritmo suave (rodaje base)',
      paceFormatted: `${formatPace(lt * 1.2)}+ /km`,
      minSecPerKm: Math.round(lt * 1.2),
      maxSecPerKm: Math.round(lt * 1.38),
      rpe: 'Esfuerzo 2/10',
      description: '≥ 20 % más lento que tu umbral (≤ 70 % reserva cardiaca)'
    },
    {
      id: 'MP',
      name: 'Ritmo Maratón',
      paceFormatted: `${formatPace(lt * 1.1)} /km`,
      minSecPerKm: Math.round(lt * 1.08),
      maxSecPerKm: Math.round(lt * 1.13),
      rpe: 'Esfuerzo 3/10',
      description: 'Economía de carrera y resistencia aeróbica larga'
    },
    {
      id: 'HMP',
      name: 'Ritmo Media Maratón',
      paceFormatted: `${formatPace(lt * 1.05)} /km`,
      minSecPerKm: Math.round(lt * 1.03),
      maxSecPerKm: Math.round(lt * 1.07),
      rpe: 'Esfuerzo 3–4/10',
      description: 'Capacidad aeróbica sostenida'
    },
    {
      id: 'LT',
      name: 'Ritmo Umbral (sostenible 1 h)',
      paceFormatted: `${formatPace(lt)} /km`,
      minSecPerKm: Math.round(lt * 0.98),
      maxSecPerKm: Math.round(lt * 1.02),
      rpe: 'Esfuerzo 4–5/10',
      description: 'Cómodamente duro: rápido sin llegar a jadear'
    },
    {
      id: '10km',
      name: 'Ritmo de 10 km',
      paceFormatted: `${formatPace(lt * 0.97)} /km`,
      minSecPerKm: Math.round(lt * 0.95),
      maxSecPerKm: Math.round(lt * 0.98),
      rpe: 'Esfuerzo 5/10',
      description: 'Ligeramente más rápido que tu ritmo umbral'
    },
    {
      id: 'VO2',
      name: 'Series rápidas (VO₂ máx)',
      paceFormatted: `${formatPace(lt * 0.9)}–${formatPace(lt * 0.94)} /km`,
      minSecPerKm: Math.round(lt * 0.89),
      maxSecPerKm: Math.round(lt * 0.94),
      rpe: 'Esfuerzo 6–7/10',
      description: '91–94 % reserva cardiaca; potencia aeróbica máxima'
    }
  ];
}

export interface ActivityAnalysis {
  distanceKm: number;
  movingTimeMin: number;
  paceSecPerKm: number;
  paceFormatted: string;
  hrrPct: number | null;
  zoneId: 'E' | 'MP' | 'LT' | 'VO2' | 'AC';
  zoneShortLabel: string;
  zoneName: string;
  zoneColor: string;
  sessionType: string;
  estimatedRpe: number;
  trainingLoad: number; // internal (esfuerzo) * external (minutes)
  estimatedKcal: number;
  cadenceSpm: number | null;
  physiologicalTarget: string;
  insights: string[];
}

export function analyzeActivity(activity: StravaActivity, profile: UserProfile): ActivityAnalysis {
  const distanceKm = Math.round((activity.distance / 1000) * 100) / 100;
  const movingTimeMin = Math.max(1, Math.round(activity.moving_time / 60));
  const paceSecPerKm =
    activity.average_speed > 0
      ? 1000 / activity.average_speed
      : distanceKm > 0
        ? activity.moving_time / distanceKm
        : 0;

  const { hrr, zones } = calculateHRZones(profile.age, profile.rhr, profile.customMhr);
  const safeRhr = zones[0] ? Math.round(profile.rhr) : 58;

  let hrrPct: number | null = null;
  if (activity.average_heartrate && hrr > 0) {
    hrrPct = Math.round(((activity.average_heartrate - safeRhr) / hrr) * 100);
    hrrPct = Math.max(20, Math.min(105, hrrPct));
  }

  // Classify intensity primarily via HRR if available, otherwise via LT pace relation
  let zoneId: ActivityAnalysis['zoneId'] = 'E';
  if (hrrPct !== null) {
    if (hrrPct <= 70) zoneId = 'E';
    else if (hrrPct <= 78) zoneId = 'MP';
    else if (hrrPct <= 86) zoneId = 'LT';
    else if (hrrPct <= 94) zoneId = 'VO2';
    else zoneId = 'AC';
  } else if (paceSecPerKm > 0) {
    const lt = profile.ltPaceSecPerKm || 300;
    if (paceSecPerKm >= lt * 1.18) zoneId = 'E';
    else if (paceSecPerKm >= lt * 1.04) zoneId = 'MP';
    else if (paceSecPerKm >= lt * 0.96) zoneId = 'LT';
    else if (paceSecPerKm >= lt * 0.88) zoneId = 'VO2';
    else zoneId = 'AC';
  }

  const zoneMeta: Record<
    ActivityAnalysis['zoneId'],
    { shortLabel: string; name: string; color: string; rpe: number; target: string }
  > = {
    E: {
      shortLabel: 'Suave',
      name: 'Ritmo Suave (Base aeróbica)',
      color: 'var(--color-zone-2)',
      rpe: 2,
      target: 'Base aeróbica, densidad capilar y quema de grasas (≤ 70 % reserva cardiaca).'
    },
    MP: {
      shortLabel: 'Moderado',
      name: 'Ritmo Moderado / Maratón',
      color: 'var(--color-zone-1)',
      rpe: 3.3,
      target: 'Eficiencia al correr y resistencia aeróbica sostenida.'
    },
    LT: {
      shortLabel: 'Umbral',
      name: 'Ritmo Umbral (Tempo)',
      color: 'var(--color-zone-3)',
      rpe: 4.5,
      target: 'Elevar el umbral para mantener ritmos más rápidos sin fatiga.'
    },
    VO2: {
      shortLabel: 'VO₂ máx',
      name: 'Alta intensidad (VO₂ máx)',
      color: 'var(--color-zone-4)',
      rpe: 6.5,
      target: 'Aumentar capacidad cardiaca y captación máxima de oxígeno (91–94 % reserva cardiaca).'
    },
    AC: {
      shortLabel: 'Anaeróbico',
      name: 'Esfuerzo Anaeróbico Máximo',
      color: 'var(--color-zone-5)',
      rpe: 8.5,
      target: 'Velocidad máxima y tolerancia a esfuerzos cortos muy intensos (95–100 %).'
    }
  };

  const meta = zoneMeta[zoneId];
  const isLongRun = distanceKm >= 14 || movingTimeMin >= 75;

  let sessionType = 'Carrera continua suave';
  if (isLongRun && (zoneId === 'E' || zoneId === 'MP')) {
    sessionType = 'Tirada larga';
  } else if (zoneId === 'MP') {
    sessionType = 'Rodaje sostenido / Progresivo';
  } else if (zoneId === 'LT') {
    sessionType = 'Tempo / Umbral de lactato';
  } else if (zoneId === 'VO2' || zoneId === 'AC') {
    sessionType = 'Sesión clave de alta intensidad / Series';
  }

  const estimatedRpe = meta.rpe;
  const trainingLoad = Math.round(estimatedRpe * movingTimeMin);
  const estimatedKcal =
    activity.calories && activity.calories > 0
      ? Math.round(activity.calories)
      : Math.round(profile.weightKg * distanceKm * 1.036);

  // Strava reports half-cadence (cycles/min) for running; double to steps/min if < 120
  const cadenceSpm = activity.average_cadence
    ? activity.average_cadence < 120
      ? Math.round(activity.average_cadence * 2)
      : Math.round(activity.average_cadence)
    : null;

  const insights: string[] = [];
  const looksLikeEasyIntent =
    /suave|easy|rodaje|recuperaci|base|trote/i.test(activity.name) ||
    (isLongRun && paceSecPerKm >= (profile.ltPaceSecPerKm || 300) * 1.12);

  if (hrrPct !== null && looksLikeEasyIntent && hrrPct > 70) {
    insights.push(
      `Atención: fuiste al ${hrrPct} % de tu reserva cardiaca. Un rodaje suave o tirada base no debe pasar del 70 % para recuperar bien.`
    );
  } else if (zoneId === 'E') {
    insights.push(
      'Intensidad controlada en zona aeróbica suave (≤ 70 % reserva cardiaca): construyes base sin acumular fatiga.'
    );
  }

  if (zoneId === 'LT' || zoneId === 'VO2' || zoneId === 'AC') {
    insights.push(
      'Sesión clave intensa: deja al menos 1 día suave o de descanso antes del próximo entrenamiento exigente.'
    );
  }

  if (movingTimeMin > 90) {
    const postCho = Math.round(profile.weightKg * 1.5);
    const postPro = Math.round(profile.weightKg * 0.3);
    insights.push(
      `Tirada > 90 min: toma 30–60 g de carbohidratos/h durante la carrera y en las 2 h posteriores ~${postCho} g de carbohidratos + ${postPro} g de proteína.`
    );
  }

  if (cadenceSpm !== null && cadenceSpm < 164) {
    insights.push(
      `Cadencia media de ${cadenceSpm} pasos/min: si notas sobrecarga articular, trabaja pasos algo más cortos y vivos en los ejercicios técnicos.`
    );
  }

  if (insights.length === 0) {
    insights.push(
      `Carga de sesión estimada: ${trainingLoad} pts (esfuerzo ${estimatedRpe}/10 × ${movingTimeMin} min). Sirve para vigilar que no subas más de un 10–15 % por semana.`
    );
  }

  return {
    distanceKm,
    movingTimeMin,
    paceSecPerKm,
    paceFormatted: `${formatPace(paceSecPerKm)} /km`,
    hrrPct,
    zoneId,
    zoneShortLabel: meta.shortLabel,
    zoneName: meta.name,
    zoneColor: meta.color,
    sessionType,
    estimatedRpe,
    trainingLoad,
    estimatedKcal,
    cadenceSpm,
    physiologicalTarget: meta.target,
    insights
  };
}

export interface WeeklyLoadSummary {
  currentKm: number;
  previousKm: number;
  currentRuns: number;
  currentMinutes: number;
  currentLoad: number;
  previousLoad: number;
  loadChangePct: number | null;
  longestRunKm: number;
  secondLongestKm: number;
  distributionAlert: string | null;
  progressionStatus: 'optimal' | 'spike' | 'recovery' | 'baseline';
  progressionMessage: string;
}

export function analyzeWeeklyLoad(
  activities: StravaActivity[],
  profile: UserProfile,
  referenceDate: Date = new Date()
): WeeklyLoadSummary {
  const endMs = referenceDate.getTime();
  const oneWeekMs = 7 * 24 * 3600 * 1000;
  const startCurrMs = endMs - oneWeekMs;
  const startPrevMs = endMs - 2 * oneWeekMs;

  const currAnalyses: ActivityAnalysis[] = [];
  const prevAnalyses: ActivityAnalysis[] = [];

  for (const act of activities) {
    const t = new Date(act.start_date).getTime();
    if (Number.isNaN(t)) continue;
    if (t >= startCurrMs && t <= endMs) {
      currAnalyses.push(analyzeActivity(act, profile));
    } else if (t >= startPrevMs && t < startCurrMs) {
      prevAnalyses.push(analyzeActivity(act, profile));
    }
  }

  const sumKm = (arr: ActivityAnalysis[]) =>
    Math.round(arr.reduce((s, a) => s + a.distanceKm, 0) * 10) / 10;
  const sumMin = (arr: ActivityAnalysis[]) => arr.reduce((s, a) => s + a.movingTimeMin, 0);
  const sumLoad = (arr: ActivityAnalysis[]) => arr.reduce((s, a) => s + a.trainingLoad, 0);

  const currentKm = sumKm(currAnalyses);
  const previousKm = sumKm(prevAnalyses);
  const currentMinutes = sumMin(currAnalyses);
  const currentLoad = sumLoad(currAnalyses);
  const previousLoad = sumLoad(prevAnalyses);

  const sortedDist = currAnalyses.map((a) => a.distanceKm).sort((a, b) => b - a);
  const longestRunKm = sortedDist[0] || 0;
  const secondLongestKm = sortedDist[1] || 0;

  let distributionAlert: string | null = null;
  if (currAnalyses.length >= 2 && longestRunKm > 0 && secondLongestKm > longestRunKm * 0.52) {
    distributionAlert = `Tu 2.ª carrera más larga (${secondLongestKm.toFixed(1)} km) supera el 50 % de la tirada larga (${longestRunKm.toFixed(1)} km).`;
  }

  let loadChangePct: number | null = null;
  let progressionStatus: WeeklyLoadSummary['progressionStatus'] = 'baseline';
  let progressionMessage = 'Sin carga previa en los últimos 8–14 días para comparar.';

  if (previousLoad > 0) {
    loadChangePct = Math.round(((currentLoad - previousLoad) / previousLoad) * 100);
    if (loadChangePct > 15) {
      progressionStatus = 'spike';
      progressionMessage = `Carga +${loadChangePct} % vs. semana previa. Supera el límite recomendado del 10–15 % (riesgo de sobreentrenamiento/lesión).`;
    } else if (loadChangePct >= 0) {
      progressionStatus = 'optimal';
      progressionMessage = `Progresión segura (+${loadChangePct} % carga) dentro de la regla del 10–15 % semanal.`;
    } else {
      progressionStatus = 'recovery';
      progressionMessage = `Semana de descarga (${loadChangePct} % carga vs. semana previa) ideal para asimilar adaptaciones.`;
    }
  } else if (currentLoad > 0) {
    progressionMessage = `Carga acumulada de ${currentLoad} pts en los últimos 7 días.`;
  }

  return {
    currentKm,
    previousKm,
    currentRuns: currAnalyses.length,
    currentMinutes,
    currentLoad,
    previousLoad,
    loadChangePct,
    longestRunKm,
    secondLongestKm,
    distributionAlert,
    progressionStatus,
    progressionMessage
  };
}

export interface WeeklyBarPoint {
  label: string;
  km: number;
  load: number;
  runs: number;
}

export interface EfficiencyPoint {
  date: string;
  name: string;
  paceSecPerKm: number;
  hrrPct: number;
  efficiencyIndex: number;
}

export interface RunningProgressStats {
  weeklyBars: WeeklyBarPoint[];
  efficiencySeries: EfficiencyPoint[];
  zoneMinutes: Array<{ id: ActivityAnalysis['zoneId']; label: string; color: string; minutes: number }>;
  totalMinutes: number;
}

export function buildRunningProgressStats(
  activities: StravaActivity[],
  profile: UserProfile,
  weeksCount = 6,
  referenceDate: Date = new Date()
): RunningProgressStats {
  const endMs = referenceDate.getTime();
  const weekMs = 7 * 86400000;

  const weeklyBars: WeeklyBarPoint[] = [];
  for (let i = weeksCount - 1; i >= 0; i--) {
    const wEnd = endMs - i * weekMs;
    const wStart = wEnd - weekMs;
    const inWeek = activities.filter((a) => {
      const t = new Date(a.start_date).getTime();
      return t >= wStart && t <= wEnd;
    });
    const analyses = inWeek.map((a) => analyzeActivity(a, profile));
    const dt = new Date(wEnd);
    const label = `${dt.getDate()}/${dt.getMonth() + 1}`;
    weeklyBars.push({
      label,
      km: Math.round(analyses.reduce((s, x) => s + x.distanceKm, 0) * 10) / 10,
      load: analyses.reduce((s, x) => s + x.trainingLoad, 0),
      runs: analyses.length
    });
  }

  const efficiencySeries: EfficiencyPoint[] = [...activities]
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
    .map((a) => ({ act: a, analysis: analyzeActivity(a, profile) }))
    .filter(({ analysis }) => analysis.hrrPct !== null && analysis.paceSecPerKm > 0)
    .slice(-16)
    .map(({ act, analysis }) => {
      const speedMps = 1000 / analysis.paceSecPerKm;
      const hrrFrac = (analysis.hrrPct as number) / 100;
      return {
        date: act.start_date.slice(0, 10),
        name: act.name,
        paceSecPerKm: Math.round(analysis.paceSecPerKm),
        hrrPct: analysis.hrrPct as number,
        efficiencyIndex: Math.round((speedMps / hrrFrac) * 10) / 10
      };
    });

  const zoneTotals = new Map<ActivityAnalysis['zoneId'], number>([
    ['E', 0],
    ['MP', 0],
    ['LT', 0],
    ['VO2', 0],
    ['AC', 0]
  ]);
  for (const act of activities) {
    const an = analyzeActivity(act, profile);
    zoneTotals.set(an.zoneId, (zoneTotals.get(an.zoneId) || 0) + an.movingTimeMin);
  }

  const zoneMeta: Array<{ id: ActivityAnalysis['zoneId']; label: string; color: string }> = [
    { id: 'E', label: 'Suave (E)', color: '#10B981' },
    { id: 'MP', label: 'Moderado / MP', color: '#38BDF8' },
    { id: 'LT', label: 'Umbral (LT)', color: '#F59E0B' },
    { id: 'VO2', label: 'VO₂ máx', color: '#FC4C02' },
    { id: 'AC', label: 'Anaeróbico', color: '#EF4444' }
  ];

  const zoneMinutes = zoneMeta.map((z) => ({
    ...z,
    minutes: zoneTotals.get(z.id) || 0
  }));
  const totalMinutes = zoneMinutes.reduce((s, z) => s + z.minutes, 0);

  return {
    weeklyBars,
    efficiencySeries,
    zoneMinutes,
    totalMinutes
  };
}

