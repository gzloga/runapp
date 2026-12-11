import React from 'react';
import {
  Download,
  ExternalLink,
  HeartPulse,
  RefreshCw,
  RotateCcw,
  Upload,
  User
} from 'lucide-react';
import type {
  ActivityLevel,
  AppState,
  ExperienceLevel,
  NutritionGoal,
  StravaConfig,
  StravaConnectionMode,
  UserProfile
} from '../types';
import {
  ACTIVITY_MULTIPLIERS,
  GOAL_LABELS,
  MONTHLY_GAIN_RATE,
  calculateCycledTargets,
  calculateNutritionTargets
} from '../lib/nutrition';
import {
  calculateHRZones,
  calculatePaceZones,
  estimateLtFrom30MinTest,
  formatPace
} from '../lib/running';
import { getEnvStravaDefaults } from '../lib/demoData';
import { exportStateJson } from '../lib/storage';

interface ProfileTabProps {
  state: AppState;
  syncing: boolean;
  syncError: string | null;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onUpdateStrava: (patch: Partial<StravaConfig>) => void;
  onSyncStrava: () => void;
  onConnectOAuth: () => void;
  onDisconnectStrava: () => void;
  onImportState: (jsonText: string) => void;
  onResetDemo: () => void;
}

export const ProfileTab: React.FC<ProfileTabProps> = ({
  state,
  syncing,
  syncError,
  onUpdateProfile,
  onUpdateStrava,
  onSyncStrava,
  onConnectOAuth,
  onDisconnectStrava,
  onImportState,
  onResetDemo
}) => {
  const { profile, strava } = state;
  const hasPublicClientId = Boolean(getEnvStravaDefaults().clientId);
  const targets = calculateNutritionTargets(profile, 0);
  const cycledPreview = calculateCycledTargets(
    profile,
    'training',
    state.activePlan ? 3 : 3,
    0
  );
  const hrZones = calculateHRZones(profile.age, profile.rhr, profile.customMhr);
  const paceZones = calculatePaceZones(profile.ltPaceSecPerKm);

  const [test30Km, setTest30Km] = React.useState('6.3');
  const [importMsg, setImportMsg] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const handleApply30MinTest = () => {
    const km = parseFloat(test30Km.replace(',', '.'));
    if (!Number.isNaN(km) && km > 1) {
      onUpdateProfile({ ltPaceSecPerKm: estimateLtFrom30MinTest(km) });
    }
  };

  const handleExport = () => {
    const blob = new Blob([exportStateJson(state)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `runfuel-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      onImportState(text);
      setImportMsg('Copia de seguridad restaurada correctamente.');
    } catch (err) {
      setImportMsg(err instanceof Error ? err.message : 'Error al importar archivo.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Strava Integration Card */}
      <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#FC4C02]" />
            Conexión con Strava
          </h2>
          {!hasPublicClientId && (
            <a
              href="https://www.strava.com/settings/api"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] text-[#FC4C02]"
            >
              Strava API <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        {hasPublicClientId ? (
          <>
            {strava.mode === 'demo' ? (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-300 leading-relaxed">
                  Conecta tu propia cuenta de Strava en un clic. Tus datos y entrenamientos se
                  guardan de forma privada en este iPhone.
                </p>
                <button
                  type="button"
                  onClick={onConnectOAuth}
                  className="w-full rounded-xl bg-[#FC4C02] py-2.5 text-xs font-bold text-white active:scale-[0.99]"
                >
                  Conectar con mi Strava
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="rounded-2xl bg-[#0B0F17] px-3 py-2.5 border border-white/5">
                  <p className="text-xs font-semibold text-white">
                    Conectado como {strava.athleteName || 'Atleta de Strava'}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {strava.lastSyncAt
                      ? `Última sincronización: ${new Date(strava.lastSyncAt).toLocaleString('es-ES')}`
                      : 'Listo para sincronizar carreras'}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onSyncStrava}
                    disabled={syncing}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FC4C02] py-2.5 text-xs font-bold text-white disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    {syncing ? 'Sincronizando...' : 'Sincronizar ahora'}
                  </button>
                  <button
                    type="button"
                    onClick={onDisconnectStrava}
                    className="rounded-xl bg-white/10 px-3.5 py-2.5 text-xs font-semibold text-slate-200"
                  >
                    Desconectar
                  </button>
                </div>
              </div>
            )}

            <details className="pt-1">
              <summary className="cursor-pointer text-[11px] text-slate-400 hover:text-slate-200">
                Configuración avanzada / desarrollador
              </summary>
              <div className="mt-2.5 space-y-2.5">
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#0B0F17] p-1">
                  {(
                    [
                      { id: 'demo', label: 'Demo' },
                      { id: 'token', label: 'Token' },
                      { id: 'oauth', label: 'OAuth' }
                    ] as Array<{ id: StravaConnectionMode; label: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onUpdateStrava({ mode: m.id })}
                      className={`rounded-lg py-1.5 text-[11px] font-semibold ${
                        strava.mode === m.id ? 'bg-[#FC4C02] text-white' : 'text-slate-400'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                {strava.mode === 'token' && (
                  <div className="space-y-2">
                    <input
                      type="password"
                      value={strava.accessToken}
                      onChange={(e) => onUpdateStrava({ accessToken: e.target.value })}
                      placeholder="Strava Access Token manual"
                      className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={onSyncStrava}
                      disabled={syncing || !strava.accessToken.trim()}
                      className="w-full rounded-xl bg-white/10 py-2 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Probar token manual
                    </button>
                  </div>
                )}
                {strava.mode === 'oauth' && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={strava.clientId}
                      onChange={(e) => onUpdateStrava({ clientId: e.target.value })}
                      placeholder="Client ID"
                      className="rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-xs text-white"
                    />
                    <input
                      type="url"
                      value={strava.proxyBaseUrl}
                      onChange={(e) => onUpdateStrava({ proxyBaseUrl: e.target.value })}
                      placeholder="URL Proxy (opcional)"
                      className="rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-xs text-white"
                    />
                  </div>
                )}
              </div>
            </details>
          </>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#0B0F17] p-1">
              {(
                [
                  { id: 'demo', label: 'Demo' },
                  { id: 'token', label: 'Token (GH Pages)' },
                  { id: 'oauth', label: 'OAuth (Vercel)' }
                ] as Array<{ id: StravaConnectionMode; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdateStrava({ mode: m.id })}
                  className={`rounded-lg py-1.5 text-[11px] font-semibold ${
                    strava.mode === m.id ? 'bg-[#FC4C02] text-white' : 'text-slate-400'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {strava.mode === 'demo' && (
              <p className="text-xs text-slate-400 leading-relaxed">
                Usando actividades de ejemplo para probar el análisis de *Science of Running*.
                Cambia a <strong className="text-slate-200">Token</strong> (para GitHub Pages) o{' '}
                <strong className="text-slate-200">OAuth</strong> (para Vercel/local) cuando quieras
                cargar tus carreras reales.
              </p>
            )}

            {strava.mode === 'token' && (
              <div className="space-y-2.5">
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Ideal para <strong className="text-slate-200">GitHub Pages</strong> sin servidor:
                  en <span className="text-slate-200">strava.com/settings/api</span> copia tu{' '}
                  <strong className="text-slate-200">Access Token</strong> (con permiso{' '}
                  <code>activity:read_all</code>) y pégalo aquí.
                </p>
                <input
                  type="password"
                  value={strava.accessToken}
                  onChange={(e) => onUpdateStrava({ accessToken: e.target.value })}
                  placeholder="Pega tu Strava Access Token"
                  className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-xs text-white"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onSyncStrava}
                    disabled={syncing || !strava.accessToken.trim()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FC4C02] py-2.5 text-xs font-bold text-white disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    Probar y sincronizar
                  </button>
                  <button
                    type="button"
                    onClick={onDisconnectStrava}
                    className="rounded-xl bg-white/10 px-3 py-2.5 text-xs font-semibold text-slate-200"
                  >
                    Desconectar
                  </button>
                </div>
              </div>
            )}

            {strava.mode === 'oauth' && (
              <div className="space-y-2.5">
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Para <strong className="text-slate-200">Vercel o local</strong> (con renovación
                  automática): introduce tu <code>Client ID</code> y la URL de tu backend proxy
                  (déjala vacía si ya estás en Vercel o en local).
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={strava.clientId}
                    onChange={(e) => onUpdateStrava({ clientId: e.target.value })}
                    placeholder="Client ID (ej. 123456)"
                    className="rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="url"
                    value={strava.proxyBaseUrl}
                    onChange={(e) => onUpdateStrava({ proxyBaseUrl: e.target.value })}
                    placeholder="URL Vercel (opcional)"
                    className="rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onConnectOAuth}
                    disabled={!strava.clientId.trim()}
                    className="flex-1 rounded-xl bg-[#FC4C02] py-2.5 text-xs font-bold text-white disabled:opacity-50"
                  >
                    Conectar con Strava
                  </button>
                  {strava.accessToken && (
                    <>
                      <button
                        type="button"
                        onClick={onSyncStrava}
                        disabled={syncing}
                        className="rounded-xl bg-white/10 px-3 py-2.5 text-xs font-semibold text-white"
                      >
                        Sincronizar
                      </button>
                      <button
                        type="button"
                        onClick={onDisconnectStrava}
                        className="rounded-xl bg-white/10 px-3 py-2.5 text-xs font-semibold text-slate-200"
                      >
                        Salir
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {syncError && (
          <p className="text-xs text-red-300 bg-red-500/15 rounded-xl px-3 py-2">{syncError}</p>
        )}
      </div>

      {/* Physical & Nutrition Profile */}
      <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-3">
        <div className="flex items-center gap-2">
          <User className="w-4 h-4 text-emerald-400" />
          <h2 className="text-sm font-bold text-white">Perfil nutricional (Harris-Benedict)</h2>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div>
            <label className="block text-slate-400 mb-1">Sexo</label>
            <select
              value={profile.sex}
              onChange={(e) => onUpdateProfile({ sex: e.target.value as 'male' | 'female' })}
              className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-2.5 py-2 text-white"
            >
              <option value="male">Hombre</option>
              <option value="female">Mujer</option>
            </select>
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Edad (años)</label>
            <input
              type="number"
              value={profile.age}
              onChange={(e) => onUpdateProfile({ age: Number(e.target.value) || 30 })}
              className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-2.5 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Peso base (kg)</label>
            <input
              type="number"
              step="0.1"
              value={profile.weightKg}
              onChange={(e) => onUpdateProfile({ weightKg: Number(e.target.value) || 70 })}
              className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-2.5 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Altura (cm)</label>
            <input
              type="number"
              value={profile.heightCm}
              onChange={(e) => onUpdateProfile({ heightCm: Number(e.target.value) || 175 })}
              className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-2.5 py-2 text-white"
            />
          </div>
        </div>

        <div className="space-y-2 text-xs">
          <div>
            <label className="block text-slate-400 mb-1">Nivel de actividad diaria</label>
            <select
              value={profile.activityLevel}
              onChange={(e) =>
                onUpdateProfile({ activityLevel: e.target.value as ActivityLevel })
              }
              className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-2.5 py-2 text-white"
            >
              {(Object.keys(ACTIVITY_MULTIPLIERS) as ActivityLevel[]).map((k) => (
                <option key={k} value={k}>
                  {ACTIVITY_MULTIPLIERS[k].label} (×{ACTIVITY_MULTIPLIERS[k].multiplier})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Objetivo</label>
            <select
              value={profile.goal}
              onChange={(e) => onUpdateProfile({ goal: e.target.value as NutritionGoal })}
              className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-2.5 py-2 text-white"
            >
              {(Object.keys(GOAL_LABELS) as NutritionGoal[]).map((k) => (
                <option key={k} value={k}>
                  {GOAL_LABELS[k]}
                </option>
              ))}
            </select>
          </div>

          {profile.goal === 'muscle_gain' && (
            <div>
              <label className="block text-slate-400 mb-1">Experiencia en fuerza</label>
              <select
                value={profile.experienceLevel}
                onChange={(e) =>
                  onUpdateProfile({ experienceLevel: e.target.value as ExperienceLevel })
                }
                className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-2.5 py-2 text-white"
              >
                {(Object.keys(MONTHLY_GAIN_RATE) as ExperienceLevel[]).map((k) => (
                  <option key={k} value={k}>
                    {MONTHLY_GAIN_RATE[k].label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {profile.goal === 'fat_loss' && (
            <div>
              <label className="block text-slate-400 mb-1">
                Ritmo déficit inicial ({profile.weeklyLossRatePct}% / semana)
              </label>
              <input
                type="range"
                min="0.4"
                max="1.0"
                step="0.05"
                value={profile.weeklyLossRatePct}
                onChange={(e) =>
                  onUpdateProfile({ weeklyLossRatePct: Number(e.target.value) })
                }
                className="w-full accent-emerald-400"
              />
            </div>
          )}

          <div>
            <label className="block text-slate-400 mb-1">
              Grasas en dieta ({profile.fatPercent}% de kcal)
            </label>
            <input
              type="range"
              min={profile.goal === 'fat_loss' ? 15 : 20}
              max={profile.goal === 'fat_loss' ? 25 : 30}
              step="1"
              value={profile.fatPercent}
              onChange={(e) => onUpdateProfile({ fatPercent: Number(e.target.value) })}
              className="w-full accent-sky-400"
            />
          </div>

          <label className="flex items-center justify-between rounded-xl bg-[#0B0F17] px-3 py-2.5">
            <span className="text-slate-300">Proteína por estatura (si hay sobrepeso)</span>
            <input
              type="checkbox"
              checked={profile.useHeightProteinRule}
              onChange={(e) => onUpdateProfile({ useHeightProteinRule: e.target.checked })}
              className="accent-emerald-400 w-4 h-4"
            />
          </label>

          <label className="flex items-center justify-between rounded-xl bg-[#0B0F17] px-3 py-2.5">
            <span className="text-slate-300">Sumar kcal de Strava al objetivo diario</span>
            <input
              type="checkbox"
              checked={profile.addStravaCaloriesToTarget}
              onChange={(e) =>
                onUpdateProfile({ addStravaCaloriesToTarget: e.target.checked })
              }
              className="accent-[#FC4C02] w-4 h-4"
            />
          </label>

          {/* Carb Cycling Config */}
          <div className="rounded-2xl bg-[#0B0F17] p-3 border border-white/5 space-y-2">
            <label className="flex items-center justify-between">
              <span className="text-slate-200 font-semibold">
                Ciclado de carbohidratos (entreno vs. descanso)
              </span>
              <input
                type="checkbox"
                checked={profile.carbCycling?.enabled ?? false}
                onChange={(e) =>
                  onUpdateProfile({
                    carbCycling: {
                      ...profile.carbCycling,
                      enabled: e.target.checked
                    }
                  })
                }
                className="accent-amber-400 w-4 h-4"
              />
            </label>
            {profile.carbCycling?.enabled && (
              <div className="space-y-2 pt-1">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Reducción en día de descanso (-{profile.carbCycling.restDayDropPct} %, máx. 20 %)
                  </label>
                  <input
                    type="range"
                    min="5"
                    max="20"
                    step="1"
                    value={profile.carbCycling.restDayDropPct}
                    onChange={(e) =>
                      onUpdateProfile({
                        carbCycling: {
                          ...profile.carbCycling,
                          restDayDropPct: Number(e.target.value)
                        }
                      })
                    }
                    className="w-full accent-amber-400"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 text-center text-[11px]">
                  <div className="rounded-xl bg-[#131A26] p-2">
                    <p className="text-slate-400">Día entreno</p>
                    <p className="font-bold text-amber-300">
                      {cycledPreview.trainingDayKcal} kcal · {cycledPreview.trainingDayCarbsG}g HC
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#131A26] p-2">
                    <p className="text-slate-400">Día descanso</p>
                    <p className="font-bold text-sky-300">
                      {cycledPreview.restDayKcal} kcal · {cycledPreview.restDayCarbsG}g HC
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Live Nutrition Output */}
        <div className="rounded-2xl bg-[#0B0F17] p-3 border border-white/5 grid grid-cols-3 gap-2 text-center text-xs">
          <div>
            <p className="text-[10px] text-slate-400">BMR / TDEE</p>
            <p className="font-bold text-white">
              {targets.bmr} / {targets.tdee}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-slate-400">Objetivo</p>
            <p className="font-bold text-emerald-400">{targets.baseTargetKcal} kcal</p>
          </div>
          <div>
            <p className="text-[10px] text-slate-400">Macros (P/HC/G)</p>
            <p className="font-bold text-slate-200">
              {targets.proteinG}/{targets.carbsG}/{targets.fatG}g
            </p>
          </div>
        </div>
      </div>

      {/* Running Zones (Science of Running) */}
      <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-3">
        <div className="flex items-center gap-2">
          <HeartPulse className="w-4 h-4 text-[#FC4C02]" />
          <h2 className="text-sm font-bold text-white">Zonas de Running (HRR y LT)</h2>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs">
          <div>
            <label className="block text-slate-400 mb-1">FC Reposo</label>
            <input
              type="number"
              value={profile.rhr}
              onChange={(e) => onUpdateProfile({ rhr: Number(e.target.value) || 55 })}
              className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-2.5 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">FC Máx (opc.)</label>
            <input
              type="number"
              placeholder={String(220 - profile.age)}
              value={profile.customMhr ?? ''}
              onChange={(e) =>
                onUpdateProfile({
                  customMhr: e.target.value ? Number(e.target.value) : undefined
                })
              }
              className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-2.5 py-2 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Meta Agua (ml)</label>
            <input
              type="number"
              step="100"
              value={profile.waterTargetMl}
              onChange={(e) => onUpdateProfile({ waterTargetMl: Number(e.target.value) || 2500 })}
              className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-2.5 py-2 text-white"
            />
          </div>
        </div>

        {/* 30-min LT Test calculator */}
        <div className="rounded-2xl bg-[#0B0F17] p-3 border border-white/5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300 font-medium">Test umbral 30 min (km recorridos)</span>
            <span className="text-[#FC4C02] font-bold">
              LT actual: {formatPace(profile.ltPaceSecPerKm)}/km
            </span>
          </div>
          <div className="flex gap-2">
            <input
              type="number"
              step="0.1"
              value={test30Km}
              onChange={(e) => setTest30Km(e.target.value)}
              className="flex-1 rounded-xl bg-[#131A26] border border-white/10 px-3 py-1.5 text-xs text-white"
            />
            <button
              type="button"
              onClick={handleApply30MinTest}
              className="rounded-xl bg-[#FC4C02]/20 px-3 py-1.5 text-xs font-semibold text-[#FC4C02]"
            >
              Calcular LT
            </button>
          </div>
        </div>

        {/* HRR Zones table */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-slate-400">
            Reserva Cardiaca (MHR {hrZones.mhr} · HRR {hrZones.hrr} ppm)
          </p>
          {hrZones.zones.map((z) => (
            <div
              key={z.id}
              className="flex items-center justify-between rounded-xl bg-[#0B0F17] px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2">
                <span
                  className="inline-block w-2 h-2 rounded-full"
                  style={{ backgroundColor: z.color }}
                />
                <span className="font-medium text-white">
                  {z.id} · {z.label}
                </span>
              </div>
              <span className="font-semibold text-slate-300">
                {z.minBpm}–{z.maxBpm} ppm
              </span>
            </div>
          ))}
        </div>

        {/* Pace Zones */}
        <div className="space-y-1.5 pt-1">
          <p className="text-[11px] font-semibold text-slate-400">Ritmos de entrenamiento</p>
          {paceZones.map((pz) => (
            <div
              key={pz.id}
              className="flex items-center justify-between rounded-xl bg-[#0B0F17] px-3 py-2 text-xs"
            >
              <span className="text-slate-200">{pz.name}</span>
              <span className="font-semibold text-[#FC4C02]">{pz.paceFormatted}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Backup & Reset */}
      <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-2.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Datos locales en este dispositivo
        </p>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-white/5 py-2 text-xs font-semibold text-slate-200"
          >
            <Download className="w-3.5 h-3.5" /> Exportar
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-white/5 py-2 text-xs font-semibold text-slate-200"
          >
            <Upload className="w-3.5 h-3.5" /> Importar
          </button>
          <button
            type="button"
            onClick={onResetDemo}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-red-500/15 py-2 text-xs font-semibold text-red-300"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Demo
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          onChange={handleFileChange}
          className="hidden"
        />
        {importMsg && <p className="text-xs text-emerald-300">{importMsg}</p>}
      </div>
    </div>
  );
};
