import React from 'react';
import {
  Droplets,
  Plus,
  Scale,
  Search,
  Trash2,
  Utensils,
  X
} from 'lucide-react';
import foodsRaw from '../data/foods.json';
import type {
  DailyLog,
  FoodItem,
  MealCategory,
  MealEntry,
  UserProfile
} from '../types';
import {
  analyzeWeightTrend,
  calculateNutritionTargets,
  getHydrationStatus,
  sumDailyMeals
} from '../lib/nutrition';

const FOODS = foodsRaw as FoodItem[];

const MEAL_SECTIONS: Array<{ id: MealCategory; label: string }> = [
  { id: 'desayuno', label: 'Desayuno' },
  { id: 'comida', label: 'Comida' },
  { id: 'cena', label: 'Cena' },
  { id: 'snacks', label: 'Snacks y Peri-entreno' }
];

function normalizeSearch(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

interface NutritionTabProps {
  selectedDate: string;
  profile: UserProfile;
  dailyLog: DailyLog;
  dailyLogs: Record<string, DailyLog>;
  stravaDayKcal: number;
  onAddMeal: (entry: MealEntry) => void;
  onDeleteMeal: (mealId: string) => void;
  onQuickWater: (deltaMl: number) => void;
  onSetClearUrine: (count: number) => void;
  onSetWeight: (weightKg: number) => void;
}

export const NutritionTab: React.FC<NutritionTabProps> = ({
  selectedDate,
  profile,
  dailyLog,
  dailyLogs,
  stravaDayKcal,
  onAddMeal,
  onDeleteMeal,
  onQuickWater,
  onSetClearUrine,
  onSetWeight
}) => {
  const [subView, setSubView] = React.useState<'meals' | 'body'>('meals');
  const [modalCategory, setModalCategory] = React.useState<MealCategory | null>(null);
  const [modalMode, setModalMode] = React.useState<'search' | 'quick'>('search');
  const [query, setQuery] = React.useState('');
  const [pickedFood, setPickedFood] = React.useState<FoodItem | null>(null);
  const [gramsInput, setGramsInput] = React.useState('100');

  // Quick custom food state
  const [quickName, setQuickName] = React.useState('');
  const [quickKcal, setQuickKcal] = React.useState('');
  const [quickProtein, setQuickProtein] = React.useState('');
  const [quickCarbs, setQuickCarbs] = React.useState('');
  const [quickFat, setQuickFat] = React.useState('');

  // Weight input state
  const [weightInput, setWeightInput] = React.useState(
    dailyLog.weightKg ? String(dailyLog.weightKg) : String(profile.weightKg)
  );

  React.useEffect(() => {
    setWeightInput(dailyLog.weightKg ? String(dailyLog.weightKg) : String(profile.weightKg));
  }, [dailyLog.weightKg, profile.weightKg, selectedDate]);

  const targets = React.useMemo(
    () => calculateNutritionTargets(profile, stravaDayKcal),
    [profile, stravaDayKcal]
  );
  const summary = React.useMemo(() => sumDailyMeals(dailyLog), [dailyLog]);
  const weightTrend = React.useMemo(
    () => analyzeWeightTrend(dailyLogs, profile),
    [dailyLogs, profile]
  );
  const hydration = getHydrationStatus(
    dailyLog.waterMl,
    dailyLog.clearUrineCount,
    profile.waterTargetMl
  );

  const filteredFoods = React.useMemo(() => {
    const q = normalizeSearch(query.trim());
    if (!q) {
      return FOODS.slice(0, 25);
    }
    return FOODS.filter((f) => normalizeSearch(f.name).includes(q)).slice(0, 40);
  }, [query]);

  const openAddFood = (cat: MealCategory) => {
    setModalCategory(cat);
    setModalMode('search');
    setPickedFood(null);
    setQuery('');
    setGramsInput('100');
  };

  const handleSelectFood = (food: FoodItem) => {
    setPickedFood(food);
    setGramsInput(String(food.servingG));
  };

  const handleConfirmFood = () => {
    if (!pickedFood || !modalCategory) return;
    const g = Math.max(1, parseFloat(gramsInput.replace(',', '.')) || pickedFood.servingG);
    const factor = g / 100;
    onAddMeal({
      id: `meal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category: modalCategory,
      foodId: pickedFood.id,
      name: pickedFood.name,
      grams: Math.round(g),
      kcal: Math.round(pickedFood.kcal * factor),
      protein: Math.round(pickedFood.protein * factor * 10) / 10,
      carbs: Math.round(pickedFood.carbs * factor * 10) / 10,
      fat: Math.round(pickedFood.fat * factor * 10) / 10,
      fiber: Math.round(pickedFood.fiber * factor * 10) / 10,
      createdAt: new Date().toISOString()
    });
    setModalCategory(null);
  };

  const handleConfirmQuick = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalCategory) return;
    const kcal = Math.max(0, parseFloat(quickKcal.replace(',', '.')) || 0);
    if (!quickName.trim() || kcal <= 0) return;
    onAddMeal({
      id: `quick-${Date.now()}`,
      category: modalCategory,
      name: quickName.trim(),
      kcal: Math.round(kcal),
      protein: Math.round((parseFloat(quickProtein.replace(',', '.')) || 0) * 10) / 10,
      carbs: Math.round((parseFloat(quickCarbs.replace(',', '.')) || 0) * 10) / 10,
      fat: Math.round((parseFloat(quickFat.replace(',', '.')) || 0) * 10) / 10,
      fiber: 0,
      createdAt: new Date().toISOString()
    });
    setQuickName('');
    setQuickKcal('');
    setQuickProtein('');
    setQuickCarbs('');
    setQuickFat('');
    setModalCategory(null);
  };

  // Weight SVG Chart points
  const chartPoints = weightTrend.points.slice(-14);
  const chartSvg = React.useMemo(() => {
    if (chartPoints.length < 2) return null;
    const weights = chartPoints.map((p) => p.weightKg);
    const minW = Math.min(...weights) - 0.5;
    const maxW = Math.max(...weights) + 0.5;
    const span = Math.max(0.5, maxW - minW);
    const w = 300;
    const h = 90;
    const coords = chartPoints.map((p, i) => {
      const x = (i / (chartPoints.length - 1)) * (w - 20) + 10;
      const y = h - 12 - ((p.weightKg - minW) / span) * (h - 24);
      return { x, y, ...p };
    });
    const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
    return { coords, polyline, w, h, minW, maxW };
  }, [chartPoints]);

  return (
    <div className="space-y-4">
      {/* Segmented Control */}
      <div className="grid grid-cols-2 rounded-2xl bg-[#131A26] p-1 border border-white/5">
        <button
          type="button"
          onClick={() => setSubView('meals')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-colors ${
            subView === 'meals' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
          }`}
        >
          <Utensils className="w-3.5 h-3.5" />
          Comidas y Kcal
        </button>
        <button
          type="button"
          onClick={() => setSubView('body')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-colors ${
            subView === 'body' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
          }`}
        >
          <Scale className="w-3.5 h-3.5" />
          Peso e Hidratación
        </button>
      </div>

      {subView === 'meals' ? (
        <>
          {/* Compact Daily Totals */}
          <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5">
            <div className="flex items-baseline justify-between">
              <div>
                <span className="text-2xl font-bold text-white">{summary.kcal}</span>
                <span className="text-xs text-slate-400"> / {targets.targetKcal} kcal</span>
              </div>
              <span className="text-xs font-semibold text-emerald-300">
                {targets.targetKcal - summary.kcal >= 0
                  ? `Quedan ${targets.targetKcal - summary.kcal}`
                  : `Exceso ${Math.abs(targets.targetKcal - summary.kcal)}`}
              </span>
            </div>
            <div className="mt-2.5 grid grid-cols-4 gap-2 text-center text-xs">
              <div className="rounded-xl bg-[#0B0F17] py-1.5">
                <p className="text-[10px] text-slate-400">Prot</p>
                <p className="font-semibold text-emerald-300">
                  {Math.round(summary.protein)}/{targets.proteinG}g
                </p>
              </div>
              <div className="rounded-xl bg-[#0B0F17] py-1.5">
                <p className="text-[10px] text-slate-400">HC</p>
                <p className="font-semibold text-amber-300">
                  {Math.round(summary.carbs)}/{targets.carbsG}g
                </p>
              </div>
              <div className="rounded-xl bg-[#0B0F17] py-1.5">
                <p className="text-[10px] text-slate-400">Grasas</p>
                <p className="font-semibold text-sky-300">
                  {Math.round(summary.fat)}/{targets.fatG}g
                </p>
              </div>
              <div className="rounded-xl bg-[#0B0F17] py-1.5">
                <p className="text-[10px] text-slate-400">Fibra</p>
                <p className="font-semibold text-slate-200">
                  {Math.round(summary.fiber)}/{targets.fiberG}g
                </p>
              </div>
            </div>
          </div>

          {/* Meal Sections */}
          {MEAL_SECTIONS.map((sec) => {
            const items = dailyLog.meals.filter((m) => m.category === sec.id);
            const secKcal = items.reduce((s, m) => s + m.kcal, 0);
            return (
              <div
                key={sec.id}
                className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-white">{sec.label}</h3>
                    <p className="text-[11px] text-slate-400">{secKcal} kcal</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openAddFood(sec.id)}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 active:scale-95"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Añadir
                  </button>
                </div>

                {items.length > 0 && (
                  <div className="space-y-1.5 pt-1 border-t border-white/5">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-[#0B0F17] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-white truncate">
                            {item.name}
                            {item.grams ? (
                              <span className="text-slate-400"> · {item.grams} g</span>
                            ) : null}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            P {item.protein}g · HC {item.carbs}g · G {item.fat}g
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-bold text-slate-200">{item.kcal} kcal</span>
                          <button
                            type="button"
                            onClick={() => onDeleteMeal(item.id)}
                            className="p-1 text-slate-500 hover:text-red-400"
                            aria-label={`Eliminar ${item.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </>
      ) : (
        <>
          {/* Weight Tracker Card */}
          <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-violet-400">
                <Scale className="w-4 h-4" />
                <h3 className="text-sm font-bold text-white">Peso diario y tendencia</h3>
              </div>
              {weightTrend.currentWeekAvg && (
                <span className="text-xs font-semibold text-violet-300">
                  Media sem: {weightTrend.currentWeekAvg.toFixed(1)} kg
                </span>
              )}
            </div>

            <div className="flex gap-2">
              <input
                type="number"
                step="0.1"
                inputMode="decimal"
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                className="flex-1 rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white"
                placeholder="Ej. 74.2"
              />
              <button
                type="button"
                onClick={() => {
                  const val = parseFloat(weightInput.replace(',', '.'));
                  if (!Number.isNaN(val) && val >= 30 && val <= 250) {
                    onSetWeight(Math.round(val * 10) / 10);
                  }
                }}
                className="rounded-xl bg-violet-500 px-4 py-2 text-xs font-bold text-slate-950 active:scale-95"
              >
                Guardar peso
              </button>
            </div>

            {chartSvg && (
              <div className="rounded-2xl bg-[#0B0F17] p-3 border border-white/5">
                <svg viewBox={`0 0 ${chartSvg.w} ${chartSvg.h}`} className="w-full h-24">
                  <polyline
                    fill="none"
                    stroke="#A78BFA"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={chartSvg.polyline}
                  />
                  {chartSvg.coords.map((pt) => (
                    <circle key={pt.date} cx={pt.x} cy={pt.y} r="3" fill="#C4B5FD" />
                  ))}
                </svg>
                <div className="flex justify-between text-[10px] text-slate-500 mt-1">
                  <span>{chartPoints[0].date.slice(5)}</span>
                  <span>Últimos {chartPoints.length} registros</span>
                  <span>{chartPoints[chartPoints.length - 1].date.slice(5)}</span>
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-[#0B0F17] p-3 border border-white/5 space-y-1">
              <p className="text-xs font-semibold text-white">{weightTrend.headline}</p>
              <p className="text-xs text-slate-400 leading-relaxed">{weightTrend.advice}</p>
            </div>
          </div>

          {/* Hydration Tracker Card */}
          <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sky-400">
                <Droplets className="w-4 h-4" />
                <h3 className="text-sm font-bold text-white">Hidratación diaria</h3>
              </div>
              <span className="text-xs font-bold text-sky-300">
                {dailyLog.waterMl} / {profile.waterTargetMl} ml
              </span>
            </div>

            <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-sky-400 transition-all"
                style={{ width: `${hydration.pct}%` }}
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onQuickWater(-250)}
                className="rounded-xl bg-white/5 py-2 text-xs font-semibold text-slate-300 active:scale-95"
              >
                -250 ml
              </button>
              <button
                type="button"
                onClick={() => onQuickWater(250)}
                className="rounded-xl bg-sky-500/20 py-2 text-xs font-semibold text-sky-300 active:scale-95"
              >
                +250 ml (Vaso)
              </button>
              <button
                type="button"
                onClick={() => onQuickWater(500)}
                className="rounded-xl bg-sky-500/30 py-2 text-xs font-semibold text-sky-200 active:scale-95"
              >
                +500 ml (Botella)
              </button>
            </div>

            <div className="pt-2 border-t border-white/5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-medium">
                  Protocolo orina clara (objetivo 5×/día)
                </span>
                <span className="text-sky-300 font-bold">{dailyLog.clearUrineCount}/5</span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onSetClearUrine(dailyLog.clearUrineCount === n ? n - 1 : n)}
                    className={`rounded-xl py-2 text-xs font-bold border transition-colors ${
                      n <= dailyLog.clearUrineCount
                        ? 'bg-sky-400/20 border-sky-400 text-sky-200'
                        : 'bg-[#0B0F17] border-white/10 text-slate-500'
                    }`}
                  >
                    #{n}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {hydration.statusLabel}. Pauta de tus libros: busca orina clara hacia el mediodía,
                bebe según sed en carrera (evita sobrehidratarte) y reduce al final de la tarde para
                no interrumpir el sueño.
              </p>
            </div>
          </div>
        </>
      )}

      {/* Add Food Bottom Sheet Modal */}
      {modalCategory && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center"
          onClick={() => setModalCategory(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl bg-[#131A26] border-t border-white/10 p-5 space-y-3.5 max-h-[88vh] flex flex-col safe-bottom"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white capitalize">
                Añadir a {modalCategory}
              </h3>
              <button
                type="button"
                onClick={() => setModalCategory(null)}
                className="p-2 rounded-full bg-white/5 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 rounded-xl bg-[#0B0F17] p-1">
              <button
                type="button"
                onClick={() => setModalMode('search')}
                className={`rounded-lg py-1.5 text-xs font-semibold ${
                  modalMode === 'search' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                Tabla ({FOODS.length} alimentos)
              </button>
              <button
                type="button"
                onClick={() => setModalMode('quick')}
                className={`rounded-lg py-1.5 text-xs font-semibold ${
                  modalMode === 'quick' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                Entrada rápida
              </button>
            </div>

            {modalMode === 'search' ? (
              pickedFood ? (
                <div className="space-y-3">
                  <div className="rounded-2xl bg-[#0B0F17] p-3.5 border border-white/10">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-white">{pickedFood.name}</h4>
                      <button
                        type="button"
                        onClick={() => setPickedFood(null)}
                        className="text-xs text-emerald-400"
                      >
                        Cambiar
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Por 100 g: {pickedFood.kcal} kcal · P {pickedFood.protein}g · HC{' '}
                      {pickedFood.carbs}g · G {pickedFood.fat}g
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Cantidad (gramos)</label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        inputMode="decimal"
                        value={gramsInput}
                        onChange={(e) => setGramsInput(e.target.value)}
                        className="flex-1 rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setGramsInput(String(pickedFood.servingG))}
                        className="rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-slate-200"
                      >
                        1 ración ({pickedFood.servingG}g)
                      </button>
                      <button
                        type="button"
                        onClick={() => setGramsInput('100')}
                        className="rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-slate-200"
                      >
                        100g
                      </button>
                    </div>
                  </div>

                  {(() => {
                    const g = Math.max(0, parseFloat(gramsInput.replace(',', '.')) || 0);
                    const f = g / 100;
                    return (
                      <div className="grid grid-cols-4 gap-2 text-center rounded-2xl bg-[#0B0F17] p-3 text-xs">
                        <div>
                          <p className="text-[10px] text-slate-400">Kcal</p>
                          <p className="font-bold text-white">{Math.round(pickedFood.kcal * f)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-400">Prot</p>
                          <p className="font-bold text-emerald-300">
                            {(pickedFood.protein * f).toFixed(1)}g
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-400">HC</p>
                          <p className="font-bold text-amber-300">
                            {(pickedFood.carbs * f).toFixed(1)}g
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-slate-400">Grasas</p>
                          <p className="font-bold text-sky-300">
                            {(pickedFood.fat * f).toFixed(1)}g
                          </p>
                        </div>
                      </div>
                    );
                  })()}

                  <button
                    type="button"
                    onClick={handleConfirmFood}
                    className="w-full rounded-2xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 active:scale-[0.99]"
                  >
                    Añadir alimento
                  </button>
                </div>
              ) : (
                <>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Buscar alimento (arroz, pollo, plátano...)"
                      className="w-full rounded-xl bg-[#0B0F17] border border-white/10 pl-9 pr-3 py-2 text-sm text-white"
                      autoFocus
                    />
                  </div>
                  <div className="overflow-y-auto space-y-1.5 pr-1 flex-1 min-h-[220px]">
                    {filteredFoods.map((food) => (
                      <button
                        key={food.id}
                        type="button"
                        onClick={() => handleSelectFood(food)}
                        className="w-full text-left rounded-xl bg-[#0B0F17] px-3 py-2.5 border border-white/5 hover:border-emerald-500/40 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">{food.name}</p>
                          <p className="text-[10px] text-slate-400">
                            P {food.protein}g · HC {food.carbs}g · G {food.fat}g (100g)
                          </p>
                        </div>
                        <span className="text-xs font-bold text-emerald-300 shrink-0">
                          {food.kcal} kcal
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )
            ) : (
              <form onSubmit={handleConfirmQuick} className="space-y-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Nombre</label>
                  <input
                    type="text"
                    required
                    value={quickName}
                    onChange={(e) => setQuickName(e.target.value)}
                    placeholder="Ej. Menú del día / Gel energético"
                    className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Calorías (kcal)*</label>
                    <input
                      type="number"
                      required
                      inputMode="numeric"
                      value={quickKcal}
                      onChange={(e) => setQuickKcal(e.target.value)}
                      className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Proteína (g)</label>
                    <input
                      type="number"
                      step="0.1"
                      inputMode="decimal"
                      value={quickProtein}
                      onChange={(e) => setQuickProtein(e.target.value)}
                      className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Carbos (g)</label>
                    <input
                      type="number"
                      step="0.1"
                      inputMode="decimal"
                      value={quickCarbs}
                      onChange={(e) => setQuickCarbs(e.target.value)}
                      className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Grasas (g)</label>
                    <input
                      type="number"
                      step="0.1"
                      inputMode="decimal"
                      value={quickFat}
                      onChange={(e) => setQuickFat(e.target.value)}
                      className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-2xl bg-emerald-500 py-3 text-sm font-bold text-slate-950"
                >
                  Guardar comida rápida
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
