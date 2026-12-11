import React from 'react';
import { Activity, Dumbbell, Flame, HelpCircle, Home, Settings, Utensils, X } from 'lucide-react';
import type {
  ActiveTab,
  ActiveTrainingPlan,
  AppState,
  CustomRecipe,
  DailyLog,
  MealCategory,
  MealEntry,
  StravaActivity,
  StravaConfig,
  UserProfile
} from './types';
import { createInitialAppState, formatLocalDateKey } from './lib/demoData';
import { analyzeActivity } from './lib/running';
import { ensureDailyLog, importStateJson, loadAppState, saveAppState } from './lib/storage';
import { buildStravaAuthUrl, exchangeStravaCode, fetchStravaActivities } from './lib/strava';
import { TodayTab } from './components/TodayTab';
import { RunningTab } from './components/RunningTab';
import { NutritionTab } from './components/NutritionTab';
import { StrengthTab } from './components/StrengthTab';
import { ProfileTab } from './components/ProfileTab';

export default function App() {
  const [state, setState] = React.useState<AppState>(() => loadAppState());
  const [activeTab, setActiveTab] = React.useState<ActiveTab>('today');
  const [strengthView, setStrengthView] = React.useState<'routine' | 'strength' | 'injuries'>(
    'routine'
  );
  const [selectedExerciseId, setSelectedExerciseId] = React.useState<string | null>(null);
  const [selectedDate, setSelectedDate] = React.useState<string>(() => formatLocalDateKey());
  const [selectedActivity, setSelectedActivity] = React.useState<StravaActivity | null>(null);
  const [syncing, setSyncing] = React.useState(false);
  const [syncError, setSyncError] = React.useState<string | null>(null);
  const [showGuide, setShowGuide] = React.useState(false);

  React.useEffect(() => {
    saveAppState(state);
  }, [state]);

  const performSync = React.useCallback(
    async (overrideStrava?: StravaConfig) => {
      setSyncing(true);
      setSyncError(null);
      try {
        const cfg = overrideStrava || state.strava;
        const result = await fetchStravaActivities(cfg);
        setState((prev) => {
          const manualRuns = prev.activities.filter((a) => a.source === 'manual');
          const merged = [...result.activities, ...manualRuns];
          return {
            ...prev,
            strava: {
              ...prev.strava,
              ...(result.updatedTokens || {}),
              lastSyncAt: new Date().toISOString()
            },
            activities: merged
          };
        });
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Error al sincronizar con Strava.');
      } finally {
        setSyncing(false);
      }
    },
    [state.strava]
  );

  // Handle OAuth redirect callback (?code=...)
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    if (!code) return;

    window.history.replaceState({}, document.title, window.location.pathname);

    (async () => {
      setSyncing(true);
      setSyncError(null);
      try {
        const tokens = await exchangeStravaCode(code, state.strava.proxyBaseUrl);
        const nextStrava: StravaConfig = {
          ...state.strava,
          mode: 'oauth',
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          expiresAt: tokens.expiresAt,
          athleteName: tokens.athleteName || 'Strava OAuth'
        };
        setState((prev) => ({ ...prev, strava: nextStrava }));
        await performSync(nextStrava);
        setActiveTab('running');
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Error al completar login de Strava.');
      } finally {
        setSyncing(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentLog = ensureDailyLog(state.dailyLogs, selectedDate);

  const dayActivities = React.useMemo(
    () => state.activities.filter((a) => a.start_date.slice(0, 10) === selectedDate),
    [state.activities, selectedDate]
  );

  const stravaDayKcal = React.useMemo(
    () =>
      dayActivities.reduce((sum, a) => sum + analyzeActivity(a, state.profile).estimatedKcal, 0),
    [dayActivities, state.profile]
  );

  const handleUpdateProfile = (patch: Partial<UserProfile>) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch }
    }));
  };

  const handleUpdateStrava = (patch: Partial<StravaConfig>) => {
    setState((prev) => ({
      ...prev,
      strava: { ...prev.strava, ...patch }
    }));
  };

  const handleAddMeal = (entry: MealEntry) => {
    setState((prev) => {
      const log = ensureDailyLog(prev.dailyLogs, selectedDate);
      const nextRecent = entry.foodId
        ? [entry.foodId, ...prev.recentFoodIds.filter((id) => id !== entry.foodId)].slice(0, 12)
        : prev.recentFoodIds;
      return {
        ...prev,
        recentFoodIds: nextRecent,
        dailyLogs: {
          ...prev.dailyLogs,
          [selectedDate]: {
            ...log,
            meals: [...log.meals, entry]
          }
        }
      };
    });
  };

  const handleEditMeal = (entry: MealEntry) => {
    setState((prev) => {
      const log = ensureDailyLog(prev.dailyLogs, selectedDate);
      return {
        ...prev,
        dailyLogs: {
          ...prev.dailyLogs,
          [selectedDate]: {
            ...log,
            meals: log.meals.map((m) => (m.id === entry.id ? entry : m))
          }
        }
      };
    });
  };

  const handleDeleteMeal = (mealId: string) => {
    setState((prev) => {
      const log = ensureDailyLog(prev.dailyLogs, selectedDate);
      return {
        ...prev,
        dailyLogs: {
          ...prev.dailyLogs,
          [selectedDate]: {
            ...log,
            meals: log.meals.filter((m) => m.id !== mealId)
          }
        }
      };
    });
  };

  const handleCopyFromDate = (fromDate: string, category?: MealCategory) => {
    setState((prev) => {
      const src = prev.dailyLogs[fromDate];
      if (!src || src.meals.length === 0) return prev;
      const toCopy = src.meals
        .filter((m) => (!category ? true : m.category === category))
        .map((m, idx) => ({
          ...m,
          id: `copy-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          createdAt: new Date().toISOString()
        }));
      if (toCopy.length === 0) return prev;
      const dest = ensureDailyLog(prev.dailyLogs, selectedDate);
      return {
        ...prev,
        dailyLogs: {
          ...prev.dailyLogs,
          [selectedDate]: {
            ...dest,
            meals: [...dest.meals, ...toCopy]
          }
        }
      };
    });
  };

  const handleToggleFavoriteFood = (foodId: string) => {
    setState((prev) => ({
      ...prev,
      favoriteFoodIds: prev.favoriteFoodIds.includes(foodId)
        ? prev.favoriteFoodIds.filter((id) => id !== foodId)
        : [foodId, ...prev.favoriteFoodIds]
    }));
  };

  const handleSaveRecipe = (recipe: CustomRecipe) => {
    setState((prev) => ({
      ...prev,
      customRecipes: [recipe, ...prev.customRecipes]
    }));
  };

  const handleDeleteRecipe = (recipeId: string) => {
    setState((prev) => ({
      ...prev,
      customRecipes: prev.customRecipes.filter((r) => r.id !== recipeId)
    }));
  };

  const handleQuickWater = (deltaMl: number) => {
    setState((prev) => {
      const log = ensureDailyLog(prev.dailyLogs, selectedDate);
      return {
        ...prev,
        dailyLogs: {
          ...prev.dailyLogs,
          [selectedDate]: {
            ...log,
            waterMl: Math.max(0, log.waterMl + deltaMl)
          }
        }
      };
    });
  };

  const handleSetClearUrine = (count: number) => {
    setState((prev) => {
      const log = ensureDailyLog(prev.dailyLogs, selectedDate);
      return {
        ...prev,
        dailyLogs: {
          ...prev.dailyLogs,
          [selectedDate]: {
            ...log,
            clearUrineCount: Math.max(0, Math.min(5, count))
          }
        }
      };
    });
  };

  const handleSetWeight = (weightKg: number) => {
    setState((prev) => {
      const log = ensureDailyLog(prev.dailyLogs, selectedDate);
      const isToday = selectedDate === formatLocalDateKey();
      return {
        ...prev,
        profile: isToday ? { ...prev.profile, weightKg } : prev.profile,
        dailyLogs: {
          ...prev.dailyLogs,
          [selectedDate]: {
            ...log,
            weightKg
          }
        }
      };
    });
  };

  const handleUpdateDailyCheckin = (patch: Partial<DailyLog>) => {
    setState((prev) => {
      const log = ensureDailyLog(prev.dailyLogs, selectedDate);
      return {
        ...prev,
        dailyLogs: {
          ...prev.dailyLogs,
          [selectedDate]: {
            ...log,
            ...patch
          }
        }
      };
    });
  };

  const handleSetActivePlan = (plan: ActiveTrainingPlan | null) => {
    setState((prev) => ({
      ...prev,
      activePlan: plan
    }));
  };

  const handleTogglePlanWorkout = (workoutKey: string) => {
    setState((prev) => {
      if (!prev.activePlan) return prev;
      const exists = prev.activePlan.completedKeys.includes(workoutKey);
      return {
        ...prev,
        activePlan: {
          ...prev.activePlan,
          completedKeys: exists
            ? prev.activePlan.completedKeys.filter((k) => k !== workoutKey)
            : [...prev.activePlan.completedKeys, workoutKey]
        }
      };
    });
  };

  const handleAddManualActivity = (activity: StravaActivity) => {
    setState((prev) => ({
      ...prev,
      activities: [activity, ...prev.activities]
    }));
  };

  const handleConnectStravaOAuth = () => {
    const clientId = state.strava.clientId.trim();
    if (!clientId) {
      setActiveTab('profile');
      return;
    }
    const redirectUri = window.location.origin + window.location.pathname;
    window.location.href = buildStravaAuthUrl(clientId, redirectUri);
  };

  const handleDisconnectStrava = () => {
    const fresh = createInitialAppState();
    setSyncError(null);
    setState((prev) => ({
      ...prev,
      strava: {
        ...fresh.strava,
        clientId: prev.strava.clientId || fresh.strava.clientId,
        proxyBaseUrl: prev.strava.proxyBaseUrl || fresh.strava.proxyBaseUrl
      },
      activities: [
        ...prev.activities.filter((a) => a.source === 'manual'),
        ...fresh.activities
      ]
    }));
  };

  const handleInspectActivity = (activity: StravaActivity) => {
    setSelectedActivity(activity);
    setActiveTab('running');
  };

  const handleOpenExercise = (exerciseId: string) => {
    setSelectedExerciseId(exerciseId);
    setActiveTab('strength');
  };

  React.useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuide]);

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    { id: 'today', label: 'Hoy', icon: <Home className="w-5 h-5" aria-hidden="true" /> },
    { id: 'running', label: 'Entrenos', icon: <Activity className="w-5 h-5" aria-hidden="true" /> },
    { id: 'nutrition', label: 'Diario', icon: <Utensils className="w-5 h-5" aria-hidden="true" /> },
    { id: 'strength', label: 'Fuerza', icon: <Dumbbell className="w-5 h-5" aria-hidden="true" /> },
    { id: 'profile', label: 'Perfil', icon: <Settings className="w-5 h-5" aria-hidden="true" /> }
  ];

  return (
    <div className="min-h-screen bg-paper text-ink flex flex-col">
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 bg-paper border-b border-rule safe-top">
        <div className="max-w-md mx-auto px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-accent-soft flex items-center justify-center shrink-0">
              <Flame className="w-4 h-4 text-accent" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-bold tracking-tight text-ink leading-none">RunFuel</h1>
              <p className="text-[11px] text-muted mt-0.5">Running y nutrición</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${
                state.strava.mode === 'demo'
                  ? 'bg-paper-2 border border-rule text-ink-2'
                  : 'bg-accent-soft text-accent'
              }`}
            >
              {state.strava.mode === 'demo' ? 'Modo demo' : 'Strava activo'}
            </span>
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="p-2 rounded-full bg-paper-2 border border-rule text-ink-2 hover:text-ink transition-colors"
              aria-label="Guía rápida de términos"
            >
              <HelpCircle className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-md mx-auto px-4 pt-4 pb-28">
        {activeTab === 'today' && (
          <TodayTab
            selectedDate={selectedDate}
            onChangeDate={setSelectedDate}
            profile={state.profile}
            dailyLog={currentLog}
            dailyLogs={state.dailyLogs}
            activities={state.activities}
            activePlan={state.activePlan}
            onQuickWater={handleQuickWater}
            onSetClearUrine={handleSetClearUrine}
            onSetWeight={handleSetWeight}
            onUpdateCheckin={handleUpdateDailyCheckin}
            onTogglePlanWorkout={handleTogglePlanWorkout}
            onInspectActivity={handleInspectActivity}
            onNavigateTab={setActiveTab}
            onOpenInjuries={() => {
              setStrengthView('injuries');
              setActiveTab('strength');
            }}
            onOpenRoutine={() => {
              setStrengthView('routine');
              setActiveTab('strength');
            }}
            onOpenExercise={handleOpenExercise}
          />
        )}

        {activeTab === 'running' && (
          <RunningTab
            profile={state.profile}
            strava={state.strava}
            activities={state.activities}
            activePlan={state.activePlan}
            painArea={currentLog.painArea}
            syncing={syncing}
            syncError={syncError}
            onSyncStrava={() => performSync()}
            onConnectOAuth={handleConnectStravaOAuth}
            onAddManualActivity={handleAddManualActivity}
            onSetActivePlan={handleSetActivePlan}
            onTogglePlanWorkout={handleTogglePlanWorkout}
            onOpenExercise={handleOpenExercise}
            onApplyEstimatedLt={(ltSec) => handleUpdateProfile({ ltPaceSecPerKm: ltSec })}
            selectedActivity={selectedActivity}
            onSelectActivity={setSelectedActivity}
            onGoToProfile={() => setActiveTab('profile')}
          />
        )}

        {activeTab === 'nutrition' && (
          <NutritionTab
            selectedDate={selectedDate}
            profile={state.profile}
            dailyLog={currentLog}
            dailyLogs={state.dailyLogs}
            activePlan={state.activePlan}
            hasRunToday={dayActivities.length > 0}
            stravaDayKcal={stravaDayKcal}
            favoriteFoodIds={state.favoriteFoodIds}
            recentFoodIds={state.recentFoodIds}
            customRecipes={state.customRecipes}
            onAddMeal={handleAddMeal}
            onEditMeal={handleEditMeal}
            onDeleteMeal={handleDeleteMeal}
            onCopyFromDate={handleCopyFromDate}
            onToggleFavoriteFood={handleToggleFavoriteFood}
            onSaveRecipe={handleSaveRecipe}
            onDeleteRecipe={handleDeleteRecipe}
            onQuickWater={handleQuickWater}
            onSetClearUrine={handleSetClearUrine}
            onSetWeight={handleSetWeight}
          />
        )}

        {activeTab === 'strength' && (
          <StrengthTab
            selectedDate={selectedDate}
            dailyLog={currentLog}
            dailyLogs={state.dailyLogs}
            initialView={strengthView}
            initialExerciseId={selectedExerciseId}
            onClearInitialExercise={() => setSelectedExerciseId(null)}
            onUpdateCheckin={handleUpdateDailyCheckin}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileTab
            state={state}
            syncing={syncing}
            syncError={syncError}
            onUpdateProfile={handleUpdateProfile}
            onUpdateStrava={handleUpdateStrava}
            onSyncStrava={() => performSync()}
            onConnectOAuth={handleConnectStravaOAuth}
            onDisconnectStrava={handleDisconnectStrava}
            onImportState={(text) => setState(importStateJson(text))}
            onResetDemo={() => setState(createInitialAppState())}
          />
        )}
      </main>

      {/* Quick Terms Guide Modal */}
      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-scrim flex items-end justify-center"
          onClick={() => setShowGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="terms-guide-title"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl bg-paper-2 border-t border-rule-strong p-5 space-y-3 max-h-[85vh] overflow-y-auto safe-bottom"
          >
            <div className="flex items-center justify-between">
              <h2 id="terms-guide-title" className="text-base font-bold text-ink">
                Guía rápida de términos
              </h2>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Cerrar guía"
                className="p-2 rounded-full bg-paper-3 text-ink-2 hover:text-ink transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="divide-y divide-rule text-xs text-ink-2 leading-relaxed">
              <div className="py-3 first:pt-1">
                <p className="font-bold text-ok">Gasto basal y gasto diario</p>
                <p className="mt-1 text-muted">
                  El gasto basal es la energía mínima en reposo. Al multiplicarlo por tu actividad
                  obtenemos tu gasto diario de mantenimiento (desde ahí se resta o suma según tu
                  objetivo).
                </p>
              </div>
              <div className="py-3">
                <p className="font-bold text-warn">Ciclado de carbohidratos</p>
                <p className="mt-1 text-muted">
                  Cuando lo activas en Perfil, los días que corres tendrás más calorías y carbos
                  para rendir mejor, y los días de descanso un poco menos, manteniendo la misma media
                  semanal.
                </p>
              </div>
              <div className="py-3">
                <p className="font-bold text-accent">% de reserva cardiaca (pulso)</p>
                <p className="mt-1 text-muted">
                  Mide lo exigente que fue la carrera entre tu pulso en reposo (0 %) y tu pulso
                  máximo (100 %). Los rodajes suaves deben ir al 70 % o menos para recuperar bien.
                </p>
              </div>
              <div className="py-3">
                <p className="font-bold text-info">Ritmo umbral (test 30 min)</p>
                <p className="mt-1 text-muted">
                  Es el ritmo más rápido que puedes mantener de forma estable alrededor de 1 hora
                  sin ahogarte. Sirve de referencia para calcular tus ritmos de rodaje suave,
                  maratón y series.
                </p>
              </div>
              <div className="py-3">
                <p className="font-bold text-ink">Puntos de carga y regla del +15 %</p>
                <p className="mt-1 text-muted">
                  Multiplicamos los minutos de carrera por la dureza (1 a 10). Subir más de un 15 %
                  respecto a la semana anterior dispara el riesgo de sobrecarga o lesión.
                </p>
              </div>
              <div className="py-3 last:pb-1">
                <p className="font-bold text-danger">Regla de dolor &gt; 3/10</p>
                <p className="mt-1 text-muted">
                  Una molestia leve (1 a 3/10) que no empeora es tolerable; si pasa de 3/10 conviene
                  parar la progresión y revisar la guía de lesiones.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fixed 5-Tab Bottom Bar */}
      <nav
        aria-label="Navegación principal"
        className="fixed bottom-0 inset-x-0 z-30 bg-paper border-t border-rule safe-bottom"
      >
        <div className="max-w-md mx-auto grid grid-cols-5 px-1 py-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-2 rounded-xl whitespace-nowrap transition-colors ${
                  active ? 'text-accent' : 'text-muted hover:text-ink'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 w-6 h-0.5 rounded-full bg-accent"
                  />
                )}
                {item.icon}
                <span className="text-[11px] font-semibold">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
