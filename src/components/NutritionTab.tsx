import React from 'react';
import {
  BookOpen,
  ChefHat,
  Copy,
  Droplets,
  Pencil,
  Pill,
  Plus,
  Scale,
  Search,
  Star,
  Trash2,
  Utensils,
  X
} from 'lucide-react';
import foodsRaw from '../data/foods.json';
import suplementosRaw from '../data/knowledge/suplementos.json';
import type {
  ActiveTrainingPlan,
  CustomRecipe,
  DailyLog,
  FoodItem,
  MealCategory,
  MealEntry,
  RecipeIngredient,
  UserProfile
} from '../types';
import {
  EMPTY_MICROS,
  analyzeWeightTrend,
  calculateCycledTargets,
  getHydrationStatus,
  getMicronutrientRDIs,
  scaleMicros,
  sumDailyMeals,
  sumDailyMicros
} from '../lib/nutrition';
import { getScheduledWorkoutForDate } from '../lib/plans';

interface SupplementItem {
  id: string;
  name_es: string;
  category: string;
  evidence_level: 'beneficial' | 'conditionally_beneficial' | 'not_recommended';
  purpose: string;
  dosage: string;
  timing: string;
  notes: string;
  cautions: string;
}

const FOODS = foodsRaw as FoodItem[];
const SUPPLEMENTS = suplementosRaw as SupplementItem[];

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

function getYesterdayKey(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

interface NutritionTabProps {
  selectedDate: string;
  profile: UserProfile;
  dailyLog: DailyLog;
  dailyLogs: Record<string, DailyLog>;
  activePlan: ActiveTrainingPlan | null;
  hasRunToday: boolean;
  stravaDayKcal: number;
  favoriteFoodIds: string[];
  recentFoodIds: string[];
  customRecipes: CustomRecipe[];
  onAddMeal: (entry: MealEntry) => void;
  onEditMeal: (entry: MealEntry) => void;
  onDeleteMeal: (mealId: string) => void;
  onCopyFromDate: (fromDate: string, category?: MealCategory) => void;
  onToggleFavoriteFood: (foodId: string) => void;
  onSaveRecipe: (recipe: CustomRecipe) => void;
  onDeleteRecipe: (recipeId: string) => void;
  onQuickWater: (deltaMl: number) => void;
  onSetClearUrine: (count: number) => void;
  onSetWeight: (weightKg: number) => void;
}

export const NutritionTab: React.FC<NutritionTabProps> = ({
  selectedDate,
  profile,
  dailyLog,
  dailyLogs,
  activePlan,
  hasRunToday,
  stravaDayKcal,
  favoriteFoodIds,
  recentFoodIds,
  customRecipes,
  onAddMeal,
  onEditMeal,
  onDeleteMeal,
  onCopyFromDate,
  onToggleFavoriteFood,
  onSaveRecipe,
  onDeleteRecipe,
  onQuickWater,
  onSetClearUrine,
  onSetWeight
}) => {
  const [subView, setSubView] = React.useState<'meals' | 'body' | 'micros'>('meals');
  const [modalCategory, setModalCategory] = React.useState<MealCategory | null>(null);
  const [modalMode, setModalMode] = React.useState<'search' | 'recipes' | 'quick'>('search');
  const [query, setQuery] = React.useState('');
  const [pickedFood, setPickedFood] = React.useState<FoodItem | null>(null);
  const [gramsInput, setGramsInput] = React.useState('100');

  // Edit Meal Modal state
  const [editingMeal, setEditingMeal] = React.useState<MealEntry | null>(null);
  const [editGrams, setEditGrams] = React.useState('100');
  const [editCategory, setEditCategory] = React.useState<MealCategory>('comida');

  // Recipe Builder state
  const [buildingRecipe, setBuildingRecipe] = React.useState(false);
  const [recipeName, setRecipeName] = React.useState('');
  const [recipeQuery, setRecipeQuery] = React.useState('');
  const [recipeDraftFood, setRecipeDraftFood] = React.useState<FoodItem | null>(null);
  const [recipeDraftGrams, setRecipeDraftGrams] = React.useState('100');
  const [recipeIngredients, setRecipeIngredients] = React.useState<RecipeIngredient[]>([]);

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

  // Supplements filter
  const [suppFilter, setSuppFilter] = React.useState<
    'all' | 'beneficial' | 'conditionally_beneficial' | 'not_recommended'
  >('all');
  const [expandedSuppId, setExpandedSuppId] = React.useState<string | null>(null);

  React.useEffect(() => {
    setWeightInput(dailyLog.weightKg ? String(dailyLog.weightKg) : String(profile.weightKg));
  }, [dailyLog.weightKg, profile.weightKg, selectedDate]);

  const scheduled = React.useMemo(
    () => getScheduledWorkoutForDate(activePlan, selectedDate),
    [activePlan, selectedDate]
  );

  const dayType: 'training' | 'long_run' | 'rest' = scheduled?.isLongRun
    ? 'long_run'
    : scheduled?.isTrainingDay || hasRunToday
      ? 'training'
      : 'rest';

  const targets = React.useMemo(
    () => calculateCycledTargets(profile, dayType, 3, stravaDayKcal),
    [profile, dayType, stravaDayKcal]
  );

  const summary = React.useMemo(() => sumDailyMeals(dailyLog), [dailyLog]);
  const dailyMicros = React.useMemo(() => sumDailyMicros(dailyLog), [dailyLog]);
  const microRDIs = React.useMemo(() => getMicronutrientRDIs(profile.sex), [profile.sex]);
  const weightTrend = React.useMemo(
    () => analyzeWeightTrend(dailyLogs, profile),
    [dailyLogs, profile]
  );
  const hydration = getHydrationStatus(
    dailyLog.waterMl,
    dailyLog.clearUrineCount,
    profile.waterTargetMl
  );

  const yesterdayKey = getYesterdayKey(selectedDate);
  const yesterdayLog = dailyLogs[yesterdayKey];
  const yesterdayHasMeals = Boolean(yesterdayLog && yesterdayLog.meals.length > 0);

  const favoriteFoods = React.useMemo(
    () => favoriteFoodIds.map((id) => FOODS.find((f) => f.id === id)).filter((f): f is FoodItem => Boolean(f)),
    [favoriteFoodIds]
  );

  const recentFoods = React.useMemo(
    () =>
      recentFoodIds
        .filter((id) => !favoriteFoodIds.includes(id))
        .map((id) => FOODS.find((f) => f.id === id))
        .filter((f): f is FoodItem => Boolean(f)),
    [recentFoodIds, favoriteFoodIds]
  );

  const filteredFoods = React.useMemo(() => {
    const q = normalizeSearch(query.trim());
    if (!q) {
      return FOODS.slice(0, 25);
    }
    return FOODS.filter((f) => normalizeSearch(f.name).includes(q)).slice(0, 40);
  }, [query]);

  const recipeSearchResults = React.useMemo(() => {
    const q = normalizeSearch(recipeQuery.trim());
    if (!q) return FOODS.slice(0, 15);
    return FOODS.filter((f) => normalizeSearch(f.name).includes(q)).slice(0, 25);
  }, [recipeQuery]);

  const openAddFood = (cat: MealCategory) => {
    setModalCategory(cat);
    setModalMode('search');
    setPickedFood(null);
    setQuery('');
    setGramsInput('100');
    setBuildingRecipe(false);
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
      micros: scaleMicros(pickedFood.micros, factor),
      createdAt: new Date().toISOString()
    });
    setModalCategory(null);
  };

  const handleAddRecipeToMeal = (recipe: CustomRecipe, mult = 1) => {
    if (!modalCategory) return;
    onAddMeal({
      id: `recipe-meal-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      category: modalCategory,
      name: mult === 1 ? recipe.name : `${recipe.name} (${mult}×)`,
      kcal: Math.round(recipe.kcal * mult),
      protein: Math.round(recipe.protein * mult * 10) / 10,
      carbs: Math.round(recipe.carbs * mult * 10) / 10,
      fat: Math.round(recipe.fat * mult * 10) / 10,
      fiber: Math.round(recipe.fiber * mult * 10) / 10,
      micros: scaleMicros(recipe.micros, mult),
      createdAt: new Date().toISOString()
    });
    setModalCategory(null);
  };

  const handleAddIngredientToRecipe = () => {
    if (!recipeDraftFood) return;
    const g = Math.max(1, parseFloat(recipeDraftGrams.replace(',', '.')) || recipeDraftFood.servingG);
    const f = g / 100;
    setRecipeIngredients((prev) => [
      ...prev,
      {
        foodId: recipeDraftFood.id,
        name: recipeDraftFood.name,
        grams: Math.round(g),
        kcal: Math.round(recipeDraftFood.kcal * f),
        protein: Math.round(recipeDraftFood.protein * f * 10) / 10,
        carbs: Math.round(recipeDraftFood.carbs * f * 10) / 10,
        fat: Math.round(recipeDraftFood.fat * f * 10) / 10,
        fiber: Math.round(recipeDraftFood.fiber * f * 10) / 10,
        micros: scaleMicros(recipeDraftFood.micros, f)
      }
    ]);
    setRecipeDraftFood(null);
    setRecipeQuery('');
  };

  const handleSaveNewRecipe = () => {
    if (!recipeName.trim() || recipeIngredients.length === 0) return;
    const totalMicros = recipeIngredients.reduce(
      (acc, ing) => ({
        iron: Math.round((acc.iron + (ing.micros?.iron || 0)) * 100) / 100,
        calcium: Math.round((acc.calcium + (ing.micros?.calcium || 0)) * 10) / 10,
        magnesium: Math.round((acc.magnesium + (ing.micros?.magnesium || 0)) * 10) / 10,
        zinc: Math.round((acc.zinc + (ing.micros?.zinc || 0)) * 100) / 100,
        sodium: Math.round((acc.sodium + (ing.micros?.sodium || 0)) * 10) / 10,
        potassium: Math.round((acc.potassium + (ing.micros?.potassium || 0)) * 10) / 10,
        vitC: Math.round((acc.vitC + (ing.micros?.vitC || 0)) * 10) / 10,
        vitD: Math.round((acc.vitD + (ing.micros?.vitD || 0)) * 100) / 100
      }),
      { ...EMPTY_MICROS }
    );
    const recipe: CustomRecipe = {
      id: `rec-${Date.now()}`,
      name: recipeName.trim(),
      ingredients: recipeIngredients,
      kcal: Math.round(recipeIngredients.reduce((s, i) => s + i.kcal, 0)),
      protein: Math.round(recipeIngredients.reduce((s, i) => s + i.protein, 0) * 10) / 10,
      carbs: Math.round(recipeIngredients.reduce((s, i) => s + i.carbs, 0) * 10) / 10,
      fat: Math.round(recipeIngredients.reduce((s, i) => s + i.fat, 0) * 10) / 10,
      fiber: Math.round(recipeIngredients.reduce((s, i) => s + i.fiber, 0) * 10) / 10,
      micros: totalMicros
    };
    onSaveRecipe(recipe);
    setBuildingRecipe(false);
    setRecipeName('');
    setRecipeIngredients([]);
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

  const openEditMeal = (entry: MealEntry) => {
    setEditingMeal(entry);
    setEditCategory(entry.category);
    setEditGrams(entry.grams ? String(entry.grams) : '100');
  };

  const handleSaveEditedMeal = () => {
    if (!editingMeal) return;
    const baseFood = editingMeal.foodId ? FOODS.find((f) => f.id === editingMeal.foodId) : undefined;
    const newG = Math.max(1, parseFloat(editGrams.replace(',', '.')) || editingMeal.grams || 100);

    if (baseFood) {
      const f = newG / 100;
      onEditMeal({
        ...editingMeal,
        category: editCategory,
        grams: Math.round(newG),
        kcal: Math.round(baseFood.kcal * f),
        protein: Math.round(baseFood.protein * f * 10) / 10,
        carbs: Math.round(baseFood.carbs * f * 10) / 10,
        fat: Math.round(baseFood.fat * f * 10) / 10,
        fiber: Math.round(baseFood.fiber * f * 10) / 10,
        micros: scaleMicros(baseFood.micros, f)
      });
    } else if (editingMeal.grams && editingMeal.grams > 0) {
      const ratio = newG / editingMeal.grams;
      onEditMeal({
        ...editingMeal,
        category: editCategory,
        grams: Math.round(newG),
        kcal: Math.round(editingMeal.kcal * ratio),
        protein: Math.round(editingMeal.protein * ratio * 10) / 10,
        carbs: Math.round(editingMeal.carbs * ratio * 10) / 10,
        fat: Math.round(editingMeal.fat * ratio * 10) / 10,
        fiber: Math.round(editingMeal.fiber * ratio * 10) / 10,
        micros: scaleMicros(editingMeal.micros, ratio)
      });
    } else {
      onEditMeal({
        ...editingMeal,
        category: editCategory
      });
    }
    setEditingMeal(null);
  };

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
    return { coords, polyline, w, h };
  }, [chartPoints]);

  const filteredSupps = React.useMemo(() => {
    if (suppFilter === 'all') return SUPPLEMENTS;
    return SUPPLEMENTS.filter((s) => s.evidence_level === suppFilter);
  }, [suppFilter]);

  return (
    <div className="space-y-4">
      {/* 3-way Segmented Control */}
      <div className="grid grid-cols-3 rounded-2xl bg-[#131A26] p-1 border border-white/5">
        <button
          type="button"
          onClick={() => setSubView('meals')}
          className={`flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold transition-colors ${
            subView === 'meals' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
          }`}
        >
          <Utensils className="w-3.5 h-3.5" />
          Comidas
        </button>
        <button
          type="button"
          onClick={() => setSubView('body')}
          className={`flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold transition-colors ${
            subView === 'body' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
          }`}
        >
          <Scale className="w-3.5 h-3.5" />
          Peso/Agua
        </button>
        <button
          type="button"
          onClick={() => setSubView('micros')}
          className={`flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold transition-colors ${
            subView === 'micros' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
          }`}
        >
          <Pill className="w-3.5 h-3.5" />
          Micros/Supl
        </button>
      </div>

      {/* VIEW 1: MEALS */}
      {subView === 'meals' && (
        <>
          <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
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

            {targets.cyclingLabel && (
              <p className="text-[11px] font-semibold text-amber-300">
                Ciclado activo: {targets.cyclingLabel}
              </p>
            )}

            <div className="grid grid-cols-4 gap-2 text-center text-xs">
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

            {yesterdayHasMeals && (
              <button
                type="button"
                onClick={() => onCopyFromDate(yesterdayKey)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                <Copy className="w-3.5 h-3.5 text-emerald-400" />
                Copiar todas las comidas de ayer
              </button>
            )}
          </div>

          {MEAL_SECTIONS.map((sec) => {
            const items = dailyLog.meals.filter((m) => m.category === sec.id);
            const secKcal = items.reduce((s, m) => s + m.kcal, 0);
            const yesterdaySecCount = yesterdayLog
              ? yesterdayLog.meals.filter((m) => m.category === sec.id).length
              : 0;
            return (
              <div
                key={sec.id}
                className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white">{sec.label}</h3>
                    <p className="text-[11px] text-slate-400">{secKcal} kcal</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {yesterdaySecCount > 0 && (
                      <button
                        type="button"
                        onClick={() => onCopyFromDate(yesterdayKey, sec.id)}
                        className="inline-flex items-center gap-1 rounded-xl bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300"
                        title="Copiar esta franja de ayer"
                      >
                        <Copy className="w-3 h-3" /> Ayer
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openAddFood(sec.id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 active:scale-95"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Añadir
                    </button>
                  </div>
                </div>

                {items.length > 0 && (
                  <div className="space-y-1.5 pt-1 border-t border-white/5">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-[#0B0F17] px-3 py-2"
                      >
                        <button
                          type="button"
                          onClick={() => openEditMeal(item)}
                          className="min-w-0 text-left flex-1"
                        >
                          <p className="text-xs font-medium text-white truncate flex items-center gap-1">
                            {item.name}
                            {item.grams ? (
                              <span className="text-slate-400"> · {item.grams} g</span>
                            ) : null}
                            <Pencil className="w-2.5 h-2.5 text-slate-500 inline shrink-0" />
                          </p>
                          <p className="text-[10px] text-slate-400">
                            P {item.protein}g · HC {item.carbs}g · G {item.fat}g
                          </p>
                        </button>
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
      )}

      {/* VIEW 2: WEIGHT & HYDRATION */}
      {subView === 'body' && (
        <>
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

      {/* VIEW 3: MICRONUTRIENTS & SUPPLEMENTS */}
      {subView === 'micros' && (
        <div className="space-y-4">
          <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-3">
            <div>
              <h2 className="text-sm font-bold text-white">Micronutrientes clave hoy</h2>
              <p className="text-[11px] text-slate-400">
                Calculado automáticamente desde tus alimentos registrados del Excel.
              </p>
            </div>

            {profile.goal === 'fat_loss' && (
              <p className="text-[11px] text-amber-200 bg-amber-500/10 rounded-xl px-3 py-2">
                En definición aumenta el riesgo de déficit en Hierro, Calcio, Magnesio, Zinc y Vitamina D.
              </p>
            )}

            <div className="space-y-2.5">
              {microRDIs.map((item) => {
                const val = dailyMicros[item.key];
                const pct = Math.min(100, Math.round((val / item.target) * 100));
                return (
                  <div key={item.key}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-200">
                        {item.label}{' '}
                        {item.deficitRisk && profile.goal === 'fat_loss' && (
                          <span className="text-[10px] text-amber-300">• clave</span>
                        )}
                      </span>
                      <span className="text-slate-300 font-semibold">
                        {val} / {item.target} {item.unit} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          pct >= 80 ? 'bg-emerald-400' : pct >= 40 ? 'bg-amber-400' : 'bg-sky-400'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-3xl bg-[#131A26] p-4 border border-white/5 space-y-3">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-amber-400" />
              <h2 className="text-sm font-bold text-white">Guía de suplementación (evidencia)</h2>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'beneficial', label: 'Evidencia A' },
                  { id: 'conditionally_beneficial', label: 'Condicional B' },
                  { id: 'not_recommended', label: 'No recom. C' }
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSuppFilter(f.id)}
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold ${
                    suppFilter === f.id
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-[#0B0F17] text-slate-300 border border-white/5'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {filteredSupps.map((s) => {
                const open = expandedSuppId === s.id;
                const badgeColor =
                  s.evidence_level === 'beneficial'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : s.evidence_level === 'conditionally_beneficial'
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-red-500/20 text-red-300';
                const badgeLabel =
                  s.evidence_level === 'beneficial'
                    ? 'A · Útil'
                    : s.evidence_level === 'conditionally_beneficial'
                      ? 'B · Condicional'
                      : 'C · Evitar';
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setExpandedSuppId(open ? null : s.id)}
                    className="w-full text-left rounded-2xl bg-[#0B0F17] p-3 border border-white/5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">{s.name_es}</span>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${badgeColor}`}>
                        {badgeLabel}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{s.purpose}</p>
                    {open && (
                      <div className="pt-2 border-t border-white/5 space-y-1 text-[11px] text-slate-300">
                        <p>
                          <strong className="text-emerald-300">Dosis:</strong> {s.dosage}
                        </p>
                        <p>
                          <strong className="text-sky-300">Timing:</strong> {s.timing}
                        </p>
                        {s.cautions && (
                          <p className="text-amber-200">
                            <strong>Precaución:</strong> {s.cautions}
                          </p>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ADD FOOD / RECIPES / QUICK MODAL */}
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

            <div className="grid grid-cols-3 rounded-xl bg-[#0B0F17] p-1">
              <button
                type="button"
                onClick={() => {
                  setModalMode('search');
                  setBuildingRecipe(false);
                }}
                className={`rounded-lg py-1.5 text-xs font-semibold ${
                  modalMode === 'search' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                Tabla ({FOODS.length})
              </button>
              <button
                type="button"
                onClick={() => setModalMode('recipes')}
                className={`rounded-lg py-1.5 text-xs font-semibold ${
                  modalMode === 'recipes' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                Mis Platos ({customRecipes.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalMode('quick');
                  setBuildingRecipe(false);
                }}
                className={`rounded-lg py-1.5 text-xs font-semibold ${
                  modalMode === 'quick' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                Rápida
              </button>
            </div>

            {/* TAB 1: SEARCH FOODS */}
            {modalMode === 'search' && (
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
                    {!query.trim() && favoriteFoods.length > 0 && (
                      <>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300 px-1 pt-1">
                          Favoritos
                        </p>
                        {favoriteFoods.map((food) => (
                          <div
                            key={`fav-${food.id}`}
                            className="rounded-xl bg-[#0B0F17] px-3 py-2 border border-amber-400/20 flex items-center justify-between gap-2"
                          >
                            <button
                              type="button"
                              onClick={() => handleSelectFood(food)}
                              className="min-w-0 text-left flex-1"
                            >
                              <p className="text-xs font-semibold text-white truncate">{food.name}</p>
                              <p className="text-[10px] text-slate-400">
                                {food.kcal} kcal · P {food.protein}g · HC {food.carbs}g
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleFavoriteFood(food.id)}
                              className="p-1 text-amber-400"
                              aria-label="Quitar favorito"
                            >
                              <Star className="w-4 h-4 fill-amber-400" />
                            </button>
                          </div>
                        ))}
                      </>
                    )}

                    {!query.trim() && recentFoods.length > 0 && (
                      <>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300 px-1 pt-2">
                          Recientes
                        </p>
                        {recentFoods.map((food) => (
                          <div
                            key={`rec-${food.id}`}
                            className="rounded-xl bg-[#0B0F17] px-3 py-2 border border-white/5 flex items-center justify-between gap-2"
                          >
                            <button
                              type="button"
                              onClick={() => handleSelectFood(food)}
                              className="min-w-0 text-left flex-1"
                            >
                              <p className="text-xs font-semibold text-white truncate">{food.name}</p>
                              <p className="text-[10px] text-slate-400">
                                {food.kcal} kcal · P {food.protein}g · HC {food.carbs}g
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleFavoriteFood(food.id)}
                              className="p-1 text-slate-500"
                              aria-label="Marcar favorito"
                            >
                              <Star className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </>
                    )}

                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1 pt-2">
                      {query.trim() ? 'Resultados' : 'Catálogo'}
                    </p>
                    {filteredFoods.map((food) => {
                      const isFav = favoriteFoodIds.includes(food.id);
                      return (
                        <div
                          key={food.id}
                          className="rounded-xl bg-[#0B0F17] px-3 py-2.5 border border-white/5 hover:border-emerald-500/40 flex items-center justify-between gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectFood(food)}
                            className="min-w-0 text-left flex-1"
                          >
                            <p className="text-xs font-semibold text-white truncate">{food.name}</p>
                            <p className="text-[10px] text-slate-400">
                              {food.kcal} kcal · P {food.protein}g · HC {food.carbs}g · G {food.fat}g
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleFavoriteFood(food.id)}
                            className={`p-1 ${isFav ? 'text-amber-400' : 'text-slate-500'}`}
                            aria-label="Favorito"
                          >
                            <Star className={`w-4 h-4 ${isFav ? 'fill-amber-400' : ''}`} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </>
              )
            )}

            {/* TAB 2: CUSTOM RECIPES */}
            {modalMode === 'recipes' && (
              <div className="overflow-y-auto space-y-3 flex-1 min-h-[240px]">
                {!buildingRecipe ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setBuildingRecipe(true);
                        setRecipeName('');
                        setRecipeIngredients([]);
                        setRecipeDraftFood(null);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 py-2.5 text-xs font-bold text-emerald-300"
                    >
                      <ChefHat className="w-4 h-4" />
                      + Crear nuevo plato / receta
                    </button>

                    {customRecipes.length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-6">
                        Aún no has creado platos propios. Guarda tus desayunos o bowls habituales para añadirlos en 1 toque.
                      </p>
                    ) : (
                      customRecipes.map((rec) => (
                        <div
                          key={rec.id}
                          className="rounded-2xl bg-[#0B0F17] p-3 border border-white/5 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-xs font-bold text-white">{rec.name}</p>
                              <p className="text-[10px] text-slate-400">
                                {rec.kcal} kcal · P {rec.protein}g · HC {rec.carbs}g · G {rec.fat}g
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onDeleteRecipe(rec.id)}
                              className="p-1 text-slate-500 hover:text-red-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {[0.5, 1, 1.5].map((mult) => (
                              <button
                                key={mult}
                                type="button"
                                onClick={() => handleAddRecipeToMeal(rec, mult)}
                                className="rounded-xl bg-emerald-500/15 py-1.5 text-[11px] font-bold text-emerald-300"
                              >
                                Añadir {mult}×
                              </button>
                            ))}
                          </div>
                        </div>
                      ))
                    )}
                  </>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white">Nuevo plato propio</span>
                      <button
                        type="button"
                        onClick={() => setBuildingRecipe(false)}
                        className="text-xs text-slate-400"
                      >
                        Volver
                      </button>
                    </div>
                    <input
                      type="text"
                      value={recipeName}
                      onChange={(e) => setRecipeName(e.target.value)}
                      placeholder="Nombre (ej. Porridge post-entreno)"
                      className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-xs text-white"
                    />

                    {recipeIngredients.length > 0 && (
                      <div className="rounded-2xl bg-[#0B0F17] p-2.5 space-y-1">
                        {recipeIngredients.map((ing, i) => (
                          <div key={i} className="flex justify-between text-[11px] text-slate-300">
                            <span>
                              {ing.name} ({ing.grams}g)
                            </span>
                            <span>{ing.kcal} kcal</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {recipeDraftFood ? (
                      <div className="rounded-2xl bg-[#0B0F17] p-3 space-y-2 border border-emerald-500/30">
                        <div className="flex justify-between text-xs">
                          <span className="font-bold text-white">{recipeDraftFood.name}</span>
                          <button
                            type="button"
                            onClick={() => setRecipeDraftFood(null)}
                            className="text-slate-400"
                          >
                            Cancelar
                          </button>
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="number"
                            value={recipeDraftGrams}
                            onChange={(e) => setRecipeDraftGrams(e.target.value)}
                            className="flex-1 rounded-xl bg-[#131A26] border border-white/10 px-3 py-1.5 text-xs text-white"
                            placeholder="gramos"
                          />
                          <button
                            type="button"
                            onClick={handleAddIngredientToRecipe}
                            className="rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950"
                          >
                            Sumar ingrediente
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          value={recipeQuery}
                          onChange={(e) => setRecipeQuery(e.target.value)}
                          placeholder="Buscar ingrediente para añadir..."
                          className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-xs text-white"
                        />
                        <div className="max-h-36 overflow-y-auto space-y-1">
                          {recipeSearchResults.map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => {
                                setRecipeDraftFood(f);
                                setRecipeDraftGrams(String(f.servingG));
                              }}
                              className="w-full text-left rounded-xl bg-[#0B0F17] px-3 py-1.5 text-xs text-slate-200 flex justify-between"
                            >
                              <span className="truncate">{f.name}</span>
                              <span className="text-emerald-300 shrink-0">{f.kcal} kcal</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleSaveNewRecipe}
                      disabled={!recipeName.trim() || recipeIngredients.length === 0}
                      className="w-full rounded-2xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950 disabled:opacity-40"
                    >
                      Guardar plato ({Math.round(recipeIngredients.reduce((s, i) => s + i.kcal, 0))} kcal)
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: QUICK ENTRY */}
            {modalMode === 'quick' && (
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

      {/* EDIT LOGGED MEAL MODAL */}
      {editingMeal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center"
          onClick={() => setEditingMeal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl bg-[#131A26] border-t border-white/10 p-5 space-y-3.5 safe-bottom"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white truncate">{editingMeal.name}</h3>
              <button
                type="button"
                onClick={() => setEditingMeal(null)}
                className="p-2 rounded-full bg-white/5 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editingMeal.grams !== undefined && (
              <div>
                <label className="block text-xs text-slate-400 mb-1">Gramos</label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={editGrams}
                  onChange={(e) => setEditGrams(e.target.value)}
                  className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white"
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-slate-400 mb-1">Comida</label>
              <select
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value as MealCategory)}
                className="w-full rounded-xl bg-[#0B0F17] border border-white/10 px-3 py-2 text-sm text-white"
              >
                {MEAL_SECTIONS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onDeleteMeal(editingMeal.id);
                  setEditingMeal(null);
                }}
                className="rounded-2xl bg-red-500/15 px-4 py-3 text-xs font-bold text-red-300"
              >
                Eliminar
              </button>
              <button
                type="button"
                onClick={handleSaveEditedMeal}
                className="flex-1 rounded-2xl bg-emerald-500 py-3 text-sm font-bold text-slate-950"
              >
                Guardar cambios
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
