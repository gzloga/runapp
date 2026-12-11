import React from 'react';
import { Activity, Flame, Home, Settings, Utensils } from 'lucide-react';
import type {
  ActiveTab,
  AppState,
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
import { ProfileTab } from './components/ProfileTab';

export default function App() {
  const [state, setState] = React.useState<AppState>(() => loadAppState());
  const [activeTab, setActiveTab] = React.useState<ActiveTab>('today');
  const [selectedDate, setSelectedDate] = React.useState<string>(() => formatLocalDateKey());
  const [selectedActivity, setSelectedActivity] = React.useState<StravaActivity | null>(null);
  const [syncing, setSyncing] = React.useState(false);
  const [syncError, setSyncError] = React.useState<string | null>(null);

  React.useEffect(() => {
    saveAppState(state);
  }, [state]);

  const performSync = React.useCallback(async (overrideStrava?: StravaConfig) => {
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
  }, [state.strava]);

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
    // Run once on mount when OAuth callback code is present
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentLog = ensureDailyLog(state.dailyLogs, selectedDate);

  const stravaDayKcal = React.useMemo(
    () =>
      state.activities
        .filter((a) => a.start_date.slice(0, 10) === selectedDate)
        .reduce((sum, a) => sum + analyzeActivity(a, state.profile).estimatedKcal, 0),
    [state.activities, state.profile, selectedDate]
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
      return {
        ...prev,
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

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    { id: 'today', label: 'Hoy', icon: <Home className="w-5 h-5" /> },
    { id: 'running', label: 'Entrenos', icon: <Activity className="w-5 h-5" /> },
    { id: 'nutrition', label: 'Diario', icon: <Utensils className="w-5 h-5" /> },
    { id: 'profile', label: 'Perfil', icon: <Settings className="w-5 h-5" /> }
  ];

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col">
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 bg-[#0B0F17]/85 backdrop-blur-lg border-b border-white/5 safe-top">
        <div className="max-w-md mx-auto px-4 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-[#FC4C02]/15 border border-[#FC4C02]/30 flex items-center justify-center">
              <Flame className="w-4 h-4 text-[#FC4C02]" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-white leading-none">RunFuel</h1>
              <p className="text-[10px] text-slate-400">Running &amp; Nutrición</p>
            </div>
          </div>
          <span
            className={`text-[10px] font-semibold px-2.5 py-1 rounded-full border ${
              state.strava.mode === 'demo'
                ? 'bg-white/5 border-white/10 text-slate-300'
                : 'bg-[#FC4C02]/15 border-[#FC4C02]/30 text-[#FC4C02]'
            }`}
          >
            {state.strava.mode === 'demo' ? 'Modo Demo' : 'Strava Activo'}
          </span>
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
            onQuickWater={handleQuickWater}
            onSetClearUrine={handleSetClearUrine}
            onSetWeight={handleSetWeight}
            onInspectActivity={handleInspectActivity}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'running' && (
          <RunningTab
            profile={state.profile}
            strava={state.strava}
            activities={state.activities}
            syncing={syncing}
            syncError={syncError}
            onSyncStrava={() => performSync()}
            onConnectOAuth={handleConnectStravaOAuth}
            onAddManualActivity={handleAddManualActivity}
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
            stravaDayKcal={stravaDayKcal}
            onAddMeal={handleAddMeal}
            onDeleteMeal={handleDeleteMeal}
            onQuickWater={handleQuickWater}
            onSetClearUrine={handleSetClearUrine}
            onSetWeight={handleSetWeight}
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

      {/* Fixed Bottom Tab Bar */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-[#0B0F17]/90 backdrop-blur-xl border-t border-white/10 safe-bottom">
        <div className="max-w-md mx-auto grid grid-cols-4 px-2 py-1.5">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-2xl transition-colors ${
                  active ? 'text-[#FC4C02]' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.icon}
                <span className="text-[10px] font-semibold">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
