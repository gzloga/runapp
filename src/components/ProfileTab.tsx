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
  const uid = React.useId();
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
      <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-ink">Conexión con Strava</h2>
          {!hasPublicClientId && (
            <a
              href="https://www.strava.com/settings/api"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent whitespace-nowrap"
            >
              Strava API <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          )}
        </div>

        {hasPublicClientId ? (
          <>
            {strava.mode === 'demo' ? (
              <div className="space-y-2.5">
                <p className="text-xs text-ink-2 leading-relaxed">
                  Conecta tu propia cuenta de Strava en un clic. Tus datos y entrenamientos se
                  guardan de forma privada en este iPhone.
                </p>
                <button
                  type="button"
                  onClick={onConnectOAuth}
                  className="w-full rounded-xl bg-accent py-2.5 text-xs font-bold text-accent-ink hover:bg-accent-hover whitespace-nowrap transition-colors"
                >
                  Conectar con mi Strava
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="rounded-xl bg-paper-3 px-3 py-2.5">
                  <p className="text-xs font-semibold text-ink">
                    Conectado como {strava.athleteName || 'Atleta de Strava'}
                  </p>
                  <p className="text-[11px] text-muted mt-0.5">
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
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-accent py-2.5 text-xs font-bold text-accent-ink hover:bg-accent-hover whitespace-nowrap transition-colors disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${syncing ? 'motion-safe:animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    {syncing ? 'Sincronizando...' : 'Sincronizar ahora'}
                  </button>
                  <button
                    type="button"
                    onClick={onDisconnectStrava}
                    className="rounded-xl bg-paper-3 px-3.5 py-2.5 text-xs font-semibold text-ink-2 hover:text-ink whitespace-nowrap transition-colors"
                  >
                    Desconectar
                  </button>
                </div>
              </div>
            )}

            <details className="pt-1">
              <summary className="cursor-pointer text-[11px] text-muted hover:text-ink">
                Configuración avanzada / desarrollador
              </summary>
              <div className="mt-2.5 space-y-2.5">
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-paper-3 p-1">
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
                      className={`rounded-lg py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                        strava.mode === m.id
                          ? 'bg-accent text-accent-ink'
                          : 'text-muted hover:text-ink'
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
                      aria-label="Strava Access Token manual"
                      className="w-full rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-xs text-ink"
                    />
                    <button
                      type="button"
                      onClick={onSyncStrava}
                      disabled={syncing || !strava.accessToken.trim()}
                      className="w-full rounded-xl bg-paper-3 py-2 text-xs font-semibold text-ink whitespace-nowrap disabled:opacity-50"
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
                      aria-label="Strava Client ID"
                      className="num rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-xs text-ink"
                    />
                    <input
                      type="url"
                      value={strava.proxyBaseUrl}
                      onChange={(e) => onUpdateStrava({ proxyBaseUrl: e.target.value })}
                      placeholder="URL Proxy (opcional)"
                      aria-label="URL Proxy de Strava (opcional)"
                      className="rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-xs text-ink"
                    />
                  </div>
                )}
              </div>
            </details>
          </>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-paper-3 p-1">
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
                  className={`rounded-lg py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                    strava.mode === m.id
                      ? 'bg-accent text-accent-ink'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {strava.mode === 'demo' && (
              <p className="text-xs text-muted leading-relaxed">
                Usando actividades de ejemplo para probar el análisis de{' '}
                <em>Science of Running</em>. Cambia a <strong className="text-ink-2">Token</strong>{' '}
                (para GitHub Pages) o <strong className="text-ink-2">OAuth</strong> (para
                Vercel/local) cuando quieras cargar tus carreras reales.
              </p>
            )}

            {strava.mode === 'token' && (
              <div className="space-y-2.5">
                <p className="text-[11px] text-muted leading-relaxed">
                  Ideal para <strong className="text-ink-2">GitHub Pages</strong> sin servidor: en{' '}
                  <span className="text-ink-2">strava.com/settings/api</span> copia tu{' '}
                  <strong className="text-ink-2">Access Token</strong> (con permiso{' '}
                  <code>activity:read_all</code>) y pégalo aquí.
                </p>
                <input
                  type="password"
                  value={strava.accessToken}
                  onChange={(e) => onUpdateStrava({ accessToken: e.target.value })}
                  placeholder="Pega tu Strava Access Token"
                  aria-label="Strava Access Token"
                  className="w-full rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-xs text-ink"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onSyncStrava}
                    disabled={syncing || !strava.accessToken.trim()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-accent py-2.5 text-xs font-bold text-accent-ink whitespace-nowrap disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${syncing ? 'motion-safe:animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    Probar y sincronizar
                  </button>
                  <button
                    type="button"
                    onClick={onDisconnectStrava}
                    className="rounded-xl bg-paper-3 px-3 py-2.5 text-xs font-semibold text-ink-2 hover:text-ink whitespace-nowrap"
                  >
                    Desconectar
                  </button>
                </div>
              </div>
            )}

            {strava.mode === 'oauth' && (
              <div className="space-y-2.5">
                <p className="text-[11px] text-muted leading-relaxed">
                  Para <strong className="text-ink-2">Vercel o local</strong> (con renovación
                  automática): introduce tu <code>Client ID</code> y la URL de tu backend proxy
                  (déjala vacía si ya estás en Vercel o en local).
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={strava.clientId}
                    onChange={(e) => onUpdateStrava({ clientId: e.target.value })}
                    placeholder="Client ID (ej. 123456)"
                    aria-label="Strava Client ID"
                    className="num rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-xs text-ink"
                  />
                  <input
                    type="url"
                    value={strava.proxyBaseUrl}
                    onChange={(e) => onUpdateStrava({ proxyBaseUrl: e.target.value })}
                    placeholder="URL Vercel (opcional)"
                    aria-label="URL proxy de Vercel (opcional)"
                    className="rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-xs text-ink"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onConnectOAuth}
                    disabled={!strava.clientId.trim()}
                    className="flex-1 rounded-xl bg-accent py-2.5 text-xs font-bold text-accent-ink whitespace-nowrap disabled:opacity-50"
                  >
                    Conectar con Strava
                  </button>
                  {strava.accessToken && (
                    <>
                      <button
                        type="button"
                        onClick={onSyncStrava}
                        disabled={syncing}
                        className="rounded-xl bg-paper-3 px-3 py-2.5 text-xs font-semibold text-ink whitespace-nowrap"
                      >
                        Sincronizar
                      </button>
                      <button
                        type="button"
                        onClick={onDisconnectStrava}
                        className="rounded-xl bg-paper-3 px-3 py-2.5 text-xs font-semibold text-ink-2 whitespace-nowrap"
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
          <p className="text-xs text-danger bg-danger-soft rounded-xl px-3 py-2">{syncError}</p>
        )}
      </section>

      {/* Physical & Nutrition Profile */}
      <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
        <div className="flex items-center gap-2">
          <User className="w-4 h-4 text-ok" aria-hidden="true" />
          <h2 className="text-sm font-bold text-ink">Tu perfil nutricional</h2>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div>
            <label htmlFor={`${uid}-sex`} className="block text-muted mb-1">
              Sexo
            </label>
            <select
              id={`${uid}-sex`}
              value={profile.sex}
              onChange={(e) => onUpdateProfile({ sex: e.target.value as 'male' | 'female' })}
              className="w-full rounded-xl bg-paper-3 border border-rule-strong px-2.5 py-2 text-ink"
            >
              <option value="male">Hombre</option>
              <option value="female">Mujer</option>
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-age`} className="block text-muted mb-1">
              Edad (años)
            </label>
            <input
              id={`${uid}-age`}
              type="number"
              value={profile.age}
              onChange={(e) => onUpdateProfile({ age: Number(e.target.value) || 30 })}
              className="num w-full rounded-xl bg-paper-3 border border-rule-strong px-2.5 py-2 text-ink"
            />
          </div>
          <div>
            <label htmlFor={`${uid}-weight`} className="block text-muted mb-1">
              Peso base (kg)
            </label>
            <input
              id={`${uid}-weight`}
              type="number"
              step="0.1"
              value={profile.weightKg}
              onChange={(e) => onUpdateProfile({ weightKg: Number(e.target.value) || 70 })}
              className="num w-full rounded-xl bg-paper-3 border border-rule-strong px-2.5 py-2 text-ink"
            />
          </div>
          <div>
            <label htmlFor={`${uid}-height`} className="block text-muted mb-1">
              Altura (cm)
            </label>
            <input
              id={`${uid}-height`}
              type="number"
              value={profile.heightCm}
              onChange={(e) => onUpdateProfile({ heightCm: Number(e.target.value) || 175 })}
              className="num w-full rounded-xl bg-paper-3 border border-rule-strong px-2.5 py-2 text-ink"
            />
          </div>
        </div>

        <div className="space-y-2.5 text-xs">
          <div>
            <label htmlFor={`${uid}-activity`} className="block text-muted mb-1">
              Nivel de actividad diaria
            </label>
            <select
              id={`${uid}-activity`}
              value={profile.activityLevel}
              onChange={(e) =>
                onUpdateProfile({ activityLevel: e.target.value as ActivityLevel })
              }
              className="w-full rounded-xl bg-paper-3 border border-rule-strong px-2.5 py-2 text-ink"
            >
              {(Object.keys(ACTIVITY_MULTIPLIERS) as ActivityLevel[]).map((k) => (
                <option key={k} value={k}>
                  {ACTIVITY_MULTIPLIERS[k].label} (×{ACTIVITY_MULTIPLIERS[k].multiplier})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`${uid}-goal`} className="block text-muted mb-1">
              Objetivo
            </label>
            <select
              id={`${uid}-goal`}
              value={profile.goal}
              onChange={(e) => onUpdateProfile({ goal: e.target.value as NutritionGoal })}
              className="w-full rounded-xl bg-paper-3 border border-rule-strong px-2.5 py-2 text-ink"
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
              <label htmlFor={`${uid}-exp`} className="block text-muted mb-1">
                Experiencia en fuerza
              </label>
              <select
                id={`${uid}-exp`}
                value={profile.experienceLevel}
                onChange={(e) =>
                  onUpdateProfile({ experienceLevel: e.target.value as ExperienceLevel })
                }
                className="w-full rounded-xl bg-paper-3 border border-rule-strong px-2.5 py-2 text-ink"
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
              <label htmlFor={`${uid}-loss-rate`} className="block text-muted mb-1">
                Ritmo déficit inicial (<span className="num">{profile.weeklyLossRatePct}%</span> / semana)
              </label>
              <input
                id={`${uid}-loss-rate`}
                type="range"
                min="0.4"
                max="1.0"
                step="0.05"
                value={profile.weeklyLossRatePct}
                onChange={(e) =>
                  onUpdateProfile({ weeklyLossRatePct: Number(e.target.value) })
                }
                className="w-full accent-ok"
              />
            </div>
          )}

          <div>
            <label htmlFor={`${uid}-fat-pct`} className="block text-muted mb-1">
              Grasas en dieta (<span className="num">{profile.fatPercent}%</span> de kcal)
            </label>
            <input
              id={`${uid}-fat-pct`}
              type="range"
              min={profile.goal === 'fat_loss' ? 15 : 20}
              max={profile.goal === 'fat_loss' ? 25 : 30}
              step="1"
              value={profile.fatPercent}
              onChange={(e) => onUpdateProfile({ fatPercent: Number(e.target.value) })}
              className="w-full accent-info"
            />
          </div>

          <label className="flex items-center justify-between rounded-xl bg-paper-3 px-3 py-2.5">
            <span className="text-ink-2">Proteína por estatura (si hay sobrepeso)</span>
            <input
              type="checkbox"
              checked={profile.useHeightProteinRule}
              onChange={(e) => onUpdateProfile({ useHeightProteinRule: e.target.checked })}
              className="accent-ok w-4 h-4"
            />
          </label>

          <label className="flex items-center justify-between rounded-xl bg-paper-3 px-3 py-2.5">
            <span className="text-ink-2">Sumar kcal de Strava al objetivo diario</span>
            <input
              type="checkbox"
              checked={profile.addStravaCaloriesToTarget}
              onChange={(e) =>
                onUpdateProfile({ addStravaCaloriesToTarget: e.target.checked })
              }
              className="accent-accent w-4 h-4"
            />
          </label>

          {/* Carb Cycling Config */}
          <div className="rounded-xl bg-paper-3 p-3 space-y-2.5">
            <label className="flex items-center justify-between">
              <span className="text-ink font-semibold">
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
                className="accent-warn w-4 h-4"
              />
            </label>
            {profile.carbCycling?.enabled && (
              <div className="space-y-2 pt-1">
                <div>
                  <label htmlFor={`${uid}-rest-drop`} className="block text-[11px] text-muted mb-1">
                    Reducción en día de descanso (-
                    <span className="num">{profile.carbCycling.restDayDropPct}%</span>, máx. 20 %)
                  </label>
                  <input
                    id={`${uid}-rest-drop`}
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
                    className="w-full accent-warn"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 text-center text-[11px]">
                  <div className="rounded-xl bg-paper-2 p-2">
                    <p className="text-muted">Día entreno</p>
                    <p className="num font-bold text-warn mt-0.5">
                      {cycledPreview.trainingDayKcal} kcal / {cycledPreview.trainingDayCarbsG}g
                    </p>
                  </div>
                  <div className="rounded-xl bg-paper-2 p-2">
                    <p className="text-muted">Día descanso</p>
                    <p className="num font-bold text-info mt-0.5">
                      {cycledPreview.restDayKcal} kcal / {cycledPreview.restDayCarbsG}g
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Live Nutrition Output */}
        <div className="rounded-xl bg-paper-3 p-3 grid grid-cols-3 gap-2 text-center text-xs">
          <div>
            <p className="text-[11px] text-muted">Basal / Gasto día</p>
            <p className="num font-bold text-ink mt-0.5">
              {targets.bmr} / {targets.tdee}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-muted">Objetivo</p>
            <p className="num font-bold text-ok mt-0.5">{targets.baseTargetKcal} kcal</p>
          </div>
          <div>
            <p className="text-[11px] text-muted">Prot / Carb / Gras</p>
            <p className="num font-bold text-ink-2 mt-0.5">
              {targets.proteinG}/{targets.carbsG}/{targets.fatG}g
            </p>
          </div>
        </div>
      </section>

      {/* Running Zones (Science of Running) */}
      <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
        <div className="flex items-center gap-2">
          <HeartPulse className="w-4 h-4 text-accent" aria-hidden="true" />
          <h2 className="text-sm font-bold text-ink">Tus zonas de pulso y ritmos</h2>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs">
          <div>
            <label htmlFor={`${uid}-rhr`} className="block text-muted mb-1">
              Pulso reposo
            </label>
            <input
              id={`${uid}-rhr`}
              type="number"
              value={profile.rhr}
              onChange={(e) => onUpdateProfile({ rhr: Number(e.target.value) || 55 })}
              className="num w-full rounded-xl bg-paper-3 border border-rule-strong px-2.5 py-2 text-ink"
            />
          </div>
          <div>
            <label htmlFor={`${uid}-mhr`} className="block text-muted mb-1">
              Pulso máx (opc.)
            </label>
            <input
              id={`${uid}-mhr`}
              type="number"
              placeholder={String(220 - profile.age)}
              value={profile.customMhr ?? ''}
              onChange={(e) =>
                onUpdateProfile({
                  customMhr: e.target.value ? Number(e.target.value) : undefined
                })
              }
              className="num w-full rounded-xl bg-paper-3 border border-rule-strong px-2.5 py-2 text-ink"
            />
          </div>
          <div>
            <label htmlFor={`${uid}-water`} className="block text-muted mb-1">
              Meta Agua (ml)
            </label>
            <input
              id={`${uid}-water`}
              type="number"
              step="100"
              value={profile.waterTargetMl}
              onChange={(e) => onUpdateProfile({ waterTargetMl: Number(e.target.value) || 2500 })}
              className="num w-full rounded-xl bg-paper-3 border border-rule-strong px-2.5 py-2 text-ink"
            />
          </div>
        </div>

        {/* 30-min LT Test calculator */}
        <div className="rounded-xl bg-paper-3 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between text-xs gap-x-3 gap-y-1">
            <span className="text-ink-2 font-medium">Test de 30 min (km recorridos)</span>
            <span className="text-accent font-bold whitespace-nowrap">
              Ritmo umbral:{' '}
              <span className="num">{formatPace(profile.ltPaceSecPerKm)}/km</span>
            </span>
          </div>
          <p className="text-[11px] text-muted">
            Corre 30 min al máximo ritmo estable que aguantes y apunta los km para calcular tus
            zonas de ritmo.
          </p>
          <div className="flex gap-2">
            <input
              type="number"
              step="0.1"
              value={test30Km}
              onChange={(e) => setTest30Km(e.target.value)}
              aria-label="Kilómetros recorridos en test de 30 minutos"
              className="num flex-1 rounded-xl bg-paper-2 border border-rule-strong px-3 py-1.5 text-xs text-ink"
            />
            <button
              type="button"
              onClick={handleApply30MinTest}
              className="rounded-xl bg-accent hover:bg-accent-hover px-3 py-1.5 text-xs font-bold text-accent-ink whitespace-nowrap transition-colors"
            >
              Calcular umbral
            </button>
          </div>
        </div>

        {/* HRR Zones table */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-muted">
            Zonas de pulso (Máx. <span className="num">{hrZones.mhr}</span>, reserva{' '}
            <span className="num">{hrZones.hrr} ppm</span>)
          </p>
          {hrZones.zones.map((z) => (
            <div
              key={z.id}
              className="flex items-center justify-between rounded-xl bg-paper-3 px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="inline-block w-1 h-4 rounded-full shrink-0"
                  style={{ backgroundColor: z.color }}
                />
                <span className="font-medium text-ink">
                  {z.id}: {z.label}
                </span>
              </div>
              <span className="num font-semibold text-ink-2 whitespace-nowrap">
                {z.minBpm} a {z.maxBpm} ppm
              </span>
            </div>
          ))}
        </div>

        {/* Pace Zones */}
        <div className="space-y-1.5 pt-1">
          <p className="text-[11px] font-semibold text-muted">Ritmos de entrenamiento</p>
          {paceZones.map((pz) => (
            <div
              key={pz.id}
              className="flex items-center justify-between rounded-xl bg-paper-3 px-3 py-2 text-xs"
            >
              <span className="text-ink-2">{pz.name}</span>
              <span className="num font-semibold text-accent whitespace-nowrap">
                {pz.paceFormatted}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Backup & Reset */}
      <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-2.5">
        <h2 className="text-xs font-semibold text-muted">Datos locales en este dispositivo</h2>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-paper-3 py-2 text-xs font-semibold text-ink-2 hover:text-ink whitespace-nowrap transition-colors"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" /> Exportar
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-paper-3 py-2 text-xs font-semibold text-ink-2 hover:text-ink whitespace-nowrap transition-colors"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" /> Importar
          </button>
          <button
            type="button"
            onClick={onResetDemo}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-danger-soft py-2 text-xs font-semibold text-danger whitespace-nowrap transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> Demo
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          onChange={handleFileChange}
          className="hidden"
        />
        {importMsg && <p className="text-xs text-ok">{importMsg}</p>}
      </section>
    </div>
  );
};
