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
  const uid = React.useId();
  const [subView, setSubView] = React.useState<'meals' | 'body' | 'micros'>('meals');
  const [modalCategory, setModalCategory] = React.useState<MealCategory | null>(null);
  const [modalMode, setModalMode] = React.useState<'search' | 'recipes' | 'quick'>('search');
  const [query, setQuery] = React.useState('');
  const [pickedFood, setPickedFood] = React.useState<FoodItem | null>(null);
  const [gramsInput, setGramsInput] = React.useState('100');

  // Edit Meal Modal state
  const [editingMeal, setEditingMeal] = React.useState<MealEntry | null>(null);

  React.useEffect(() => {
    if (!modalCategory && !editingMeal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingMeal) setEditingMeal(null);
        else if (modalCategory) setModalCategory(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalCategory, editingMeal]);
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
      <div className="grid grid-cols-3 rounded-2xl bg-paper-2 p-1 border border-rule">
        <button
          type="button"
          onClick={() => setSubView('meals')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
            subView === 'meals' ? 'bg-ok text-ok-ink' : 'text-ink-2 hover:text-ink'
          }`}
        >
          <Utensils className="w-3.5 h-3.5" aria-hidden="true" />
          Comidas
        </button>
        <button
          type="button"
          onClick={() => setSubView('body')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
            subView === 'body' ? 'bg-info text-info-ink' : 'text-ink-2 hover:text-ink'
          }`}
        >
          <Scale className="w-3.5 h-3.5" aria-hidden="true" />
          Peso/Agua
        </button>
        <button
          type="button"
          onClick={() => setSubView('micros')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
            subView === 'micros' ? 'bg-warn text-warn-ink' : 'text-ink-2 hover:text-ink'
          }`}
        >
          <Pill className="w-3.5 h-3.5" aria-hidden="true" />
          Nutrientes
        </button>
      </div>

      {/* VIEW 1: MEALS */}
      {subView === 'meals' && (
        <>
          <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <span className="num text-2xl font-bold text-ink">{summary.kcal}</span>
                <span className="num text-xs text-muted"> / {targets.targetKcal} kcal</span>
              </div>
              <span className="text-xs font-semibold text-ok">
                {targets.targetKcal - summary.kcal >= 0 ? (
                  <>
                    Quedan <span className="num">{targets.targetKcal - summary.kcal}</span>
                  </>
                ) : (
                  <>
                    Exceso <span className="num">{Math.abs(targets.targetKcal - summary.kcal)}</span>
                  </>
                )}
              </span>
            </div>

            {targets.cyclingLabel && (
              <p className="text-[11px] font-semibold text-warn">
                Ajuste del día: {targets.cyclingLabel}
              </p>
            )}

            <div className="grid grid-cols-4 gap-2 text-center text-xs">
              <div className="rounded-xl bg-paper-3 py-2">
                <p className="text-[11px] text-muted">Proteína</p>
                <p className="num font-semibold text-ok">
                  {Math.round(summary.protein)}/{targets.proteinG}g
                </p>
              </div>
              <div className="rounded-xl bg-paper-3 py-2">
                <p className="text-[11px] text-muted">Carbos</p>
                <p className="num font-semibold text-warn">
                  {Math.round(summary.carbs)}/{targets.carbsG}g
                </p>
              </div>
              <div className="rounded-xl bg-paper-3 py-2">
                <p className="text-[11px] text-muted">Grasas</p>
                <p className="num font-semibold text-info">
                  {Math.round(summary.fat)}/{targets.fatG}g
                </p>
              </div>
              <div className="rounded-xl bg-paper-3 py-2">
                <p className="text-[11px] text-muted">Fibra</p>
                <p className="num font-semibold text-ink-2">
                  {Math.round(summary.fiber)}/{targets.fiberG}g
                </p>
              </div>
            </div>

            {yesterdayHasMeals && (
              <button
                type="button"
                onClick={() => onCopyFromDate(yesterdayKey)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-paper-3 py-2 text-xs font-semibold text-ink-2 hover:text-ink whitespace-nowrap transition-colors"
              >
                <Copy className="w-3.5 h-3.5 text-ok" aria-hidden="true" />
                Copiar ayer
              </button>
            )}
          </section>

          {MEAL_SECTIONS.map((sec) => {
            const items = dailyLog.meals.filter((m) => m.category === sec.id);
            const secKcal = items.reduce((s, m) => s + m.kcal, 0);
            const yesterdaySecCount = yesterdayLog
              ? yesterdayLog.meals.filter((m) => m.category === sec.id).length
              : 0;
            return (
              <section
                key={sec.id}
                className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-ink">{sec.label}</h3>
                    <p className="num text-[11px] text-muted">{secKcal} kcal</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {yesterdaySecCount > 0 && (
                      <button
                        type="button"
                        onClick={() => onCopyFromDate(yesterdayKey, sec.id)}
                        className="inline-flex items-center gap-1 rounded-xl bg-paper-3 px-2.5 py-1.5 text-[11px] font-semibold text-ink-2 hover:text-ink whitespace-nowrap transition-colors"
                        title="Copiar esta franja de ayer"
                      >
                        <Copy className="w-3 h-3" aria-hidden="true" /> Ayer
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openAddFood(sec.id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-ok-soft px-3 py-1.5 text-xs font-semibold text-ok whitespace-nowrap transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      Añadir
                    </button>
                  </div>
                </div>

                {items.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-rule">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-paper-3 px-3 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-ink truncate">
                            {item.name}
                            {item.grams ? (
                              <span className="num text-muted"> ({item.grams} g)</span>
                            ) : null}
                          </p>
                          <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] text-muted mt-0.5">
                            <span>
                              Prot. <span className="num">{item.protein}g</span>
                            </span>
                            <span>
                              Carbos <span className="num">{item.carbs}g</span>
                            </span>
                            <span>
                              Grasas <span className="num">{item.fat}g</span>
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="num text-xs font-bold text-ink-2">{item.kcal} kcal</span>
                          <button
                            type="button"
                            onClick={() => openEditMeal(item)}
                            className="p-1.5 rounded-lg bg-paper-2 text-muted hover:text-ink transition-colors"
                            aria-label={`Editar ${item.name}`}
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteMeal(item.id)}
                            className="p-1.5 rounded-lg text-muted hover:text-danger transition-colors"
                            aria-label={`Eliminar ${item.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </>
      )}

      {/* VIEW 2: WEIGHT & HYDRATION */}
      {subView === 'body' && (
        <>
          <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-plum">
                <Scale className="w-4 h-4" aria-hidden="true" />
                <h3 className="text-sm font-bold text-ink">Peso diario y tendencia</h3>
              </div>
              {weightTrend.currentWeekAvg && (
                <span className="text-xs font-semibold text-plum">
                  Media sem: <span className="num">{weightTrend.currentWeekAvg.toFixed(1)} kg</span>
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
                className="num flex-1 rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-sm text-ink"
                placeholder="Ej. 74.2"
                aria-label="Peso diario en kg"
              />
              <button
                type="button"
                onClick={() => {
                  const val = parseFloat(weightInput.replace(',', '.'));
                  if (!Number.isNaN(val) && val >= 30 && val <= 250) {
                    onSetWeight(Math.round(val * 10) / 10);
                  }
                }}
                className="rounded-xl bg-plum px-4 py-2 text-xs font-bold text-plum-ink whitespace-nowrap transition-colors"
              >
                Guardar peso
              </button>
            </div>

            {chartSvg && (
              <div className="rounded-xl bg-paper-3 p-3">
                <svg
                  viewBox={`0 0 ${chartSvg.w} ${chartSvg.h}`}
                  className="w-full h-24"
                  role="img"
                  aria-label="Tendencia semanal de peso corporal"
                >
                  <polyline
                    fill="none"
                    stroke="var(--color-plum)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={chartSvg.polyline}
                  />
                  {chartSvg.coords.map((pt) => (
                    <circle key={pt.date} cx={pt.x} cy={pt.y} r="3" fill="var(--color-ink)" />
                  ))}
                </svg>
                <div className="flex justify-between text-[11px] text-muted mt-1">
                  <span className="num">{chartPoints[0].date.slice(5)}</span>
                  <span>
                    Últimos <span className="num">{chartPoints.length}</span> registros
                  </span>
                  <span className="num">{chartPoints[chartPoints.length - 1].date.slice(5)}</span>
                </div>
              </div>
            )}

            <div className="rounded-xl bg-paper-3 p-3 space-y-1">
              <p className="text-xs font-semibold text-ink">{weightTrend.headline}</p>
              <p className="text-xs text-muted leading-relaxed">{weightTrend.advice}</p>
            </div>
          </section>

          <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-info">
                <Droplets className="w-4 h-4" aria-hidden="true" />
                <h3 className="text-sm font-bold text-ink">Hidratación diaria</h3>
              </div>
              <span className="num text-xs font-bold text-info">
                {dailyLog.waterMl} / {profile.waterTargetMl} ml
              </span>
            </div>

            <div
              className="h-2.5 w-full rounded-full bg-paper-3 overflow-hidden"
              role="progressbar"
              aria-valuenow={hydration.pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Progreso de hidratación diaria"
            >
              <div
                className="h-full w-full origin-left rounded-full bg-info transition-transform duration-300 ease-out"
                style={{ transform: `scaleX(${Math.max(0.01, hydration.pct / 100)})` }}
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onQuickWater(-250)}
                className="num rounded-xl bg-paper-3 py-2 text-xs font-semibold text-ink-2 hover:text-ink whitespace-nowrap transition-colors"
              >
                -250 ml
              </button>
              <button
                type="button"
                onClick={() => onQuickWater(250)}
                className="num rounded-xl bg-info-soft py-2 text-xs font-semibold text-info whitespace-nowrap transition-colors"
              >
                +250 ml (Vaso)
              </button>
              <button
                type="button"
                onClick={() => onQuickWater(500)}
                className="num rounded-xl bg-info py-2 text-xs font-bold text-info-ink whitespace-nowrap transition-colors"
              >
                +500 ml
              </button>
            </div>

            <div className="pt-2.5 border-t border-rule space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-ink-2 font-medium">
                  Protocolo orina clara (objetivo 5 veces al día)
                </span>
                <span className="num text-info font-bold">{dailyLog.clearUrineCount}/5</span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onSetClearUrine(dailyLog.clearUrineCount === n ? n - 1 : n)}
                    className={`num rounded-xl py-2 text-xs font-bold border transition-colors ${
                      n <= dailyLog.clearUrineCount
                        ? 'bg-info-soft border-info text-info'
                        : 'bg-paper-3 border-transparent text-muted hover:text-ink'
                    }`}
                  >
                    #{n}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-muted leading-relaxed">
                {hydration.statusLabel}. Pauta de tus libros: busca orina clara hacia el mediodía,
                bebe según sed en carrera (evita sobrehidratarte) y reduce al final de la tarde para
                no interrumpir el sueño.
              </p>
            </div>
          </section>
        </>
      )}

      {/* VIEW 3: MICRONUTRIENTS & SUPPLEMENTS */}
      {subView === 'micros' && (
        <div className="space-y-4">
          <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
            <div>
              <h2 className="text-sm font-bold text-ink">Micronutrientes clave hoy</h2>
              <p className="text-[11px] text-muted mt-0.5">
                Calculado automáticamente desde tus alimentos registrados del Excel.
              </p>
            </div>

            {profile.goal === 'fat_loss' && (
              <p className="text-[11px] text-warn bg-warn-soft rounded-xl px-3 py-2">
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
                      <span className="text-ink-2">
                        {item.label}{' '}
                        {item.deficitRisk && profile.goal === 'fat_loss' && (
                          <span className="text-[11px] text-warn">(clave)</span>
                        )}
                      </span>
                      <span className="num text-ink-2 font-semibold">
                        {val} / {item.target} {item.unit} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-paper-3 overflow-hidden">
                      <div
                        className={`h-full w-full origin-left rounded-full transition-transform duration-300 ease-out ${
                          pct >= 80 ? 'bg-ok' : pct >= 40 ? 'bg-warn' : 'bg-info'
                        }`}
                        style={{ transform: `scaleX(${Math.max(0.01, pct / 100)})` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl bg-paper-2 p-4 border border-rule space-y-3">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-warn" aria-hidden="true" />
              <h2 className="text-sm font-bold text-ink">Guía de suplementación (evidencia)</h2>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'beneficial', label: 'Con evidencia' },
                  { id: 'conditionally_beneficial', label: 'Según caso' },
                  { id: 'not_recommended', label: 'No recomendados' }
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSuppFilter(f.id)}
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                    suppFilter === f.id
                      ? 'bg-warn text-warn-ink'
                      : 'bg-paper-3 text-ink-2 hover:text-ink'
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
                    ? 'bg-ok-soft text-ok'
                    : s.evidence_level === 'conditionally_beneficial'
                      ? 'bg-warn-soft text-warn'
                      : 'bg-danger-soft text-danger';
                const badgeLabel =
                  s.evidence_level === 'beneficial'
                    ? 'Útil'
                    : s.evidence_level === 'conditionally_beneficial'
                      ? 'Según caso'
                      : 'Evitar';
                return (
                  <article key={s.id} className="rounded-xl bg-paper-3 p-3 space-y-1.5">
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setExpandedSuppId(open ? null : s.id)}
                      className="w-full flex items-center justify-between gap-2 text-left whitespace-nowrap"
                    >
                      <span className="text-xs font-bold text-ink truncate">{s.name_es}</span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${badgeColor}`}
                      >
                        {badgeLabel}
                      </span>
                    </button>
                    <p className="text-[11px] text-muted">{s.purpose}</p>
                    {open && (
                      <div className="pt-2 border-t border-rule space-y-1 text-[11px] text-ink-2">
                        <p>
                          <strong className="text-ok">Dosis:</strong> {s.dosage}
                        </p>
                        <p>
                          <strong className="text-info">Timing:</strong> {s.timing}
                        </p>
                        {s.cautions && (
                          <p className="text-warn">
                            <strong>Precaución:</strong> {s.cautions}
                          </p>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ADD FOOD / RECIPES / QUICK MODAL */}
      {modalCategory && (
        <div
          className="fixed inset-0 z-50 bg-scrim flex items-end justify-center"
          onClick={() => setModalCategory(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${uid}-add-title`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl bg-paper-2 border-t border-rule-strong p-5 space-y-3.5 max-h-[88vh] flex flex-col safe-bottom"
          >
            <div className="flex items-center justify-between">
              <h3 id={`${uid}-add-title`} className="text-base font-bold text-ink capitalize">
                Añadir a {modalCategory}
              </h3>
              <button
                type="button"
                onClick={() => setModalCategory(null)}
                aria-label="Cerrar añadir comida"
                className="p-2 rounded-full bg-paper-3 text-ink-2 hover:text-ink"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-3 rounded-xl bg-paper-3 p-1">
              <button
                type="button"
                onClick={() => {
                  setModalMode('search');
                  setBuildingRecipe(false);
                }}
                className={`rounded-lg py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  modalMode === 'search' ? 'bg-ok text-ok-ink' : 'text-ink-2 hover:text-ink'
                }`}
              >
                Tabla (<span className="num">{FOODS.length}</span>)
              </button>
              <button
                type="button"
                onClick={() => setModalMode('recipes')}
                className={`rounded-lg py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  modalMode === 'recipes' ? 'bg-ok text-ok-ink' : 'text-ink-2 hover:text-ink'
                }`}
              >
                Mis Platos (<span className="num">{customRecipes.length}</span>)
              </button>
              <button
                type="button"
                onClick={() => {
                  setModalMode('quick');
                  setBuildingRecipe(false);
                }}
                className={`rounded-lg py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  modalMode === 'quick' ? 'bg-ok text-ok-ink' : 'text-ink-2 hover:text-ink'
                }`}
              >
                Rápida
              </button>
            </div>

            {/* TAB 1: SEARCH FOODS */}
            {modalMode === 'search' && (
              pickedFood ? (
                <div className="space-y-3 overflow-y-auto flex-1 pr-0.5">
                  <div className="rounded-xl bg-paper-3 p-3.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-ink">{pickedFood.name}</h4>
                      <button
                        type="button"
                        onClick={() => setPickedFood(null)}
                        className="text-xs font-semibold text-ok whitespace-nowrap"
                      >
                        Cambiar
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted mt-1">
                      <span>Por 100 g:</span>
                      <span>
                        <span className="num">{pickedFood.kcal}</span> kcal
                      </span>
                      <span>
                        Prot. <span className="num">{pickedFood.protein}g</span>
                      </span>
                      <span>
                        Carbos <span className="num">{pickedFood.carbs}g</span>
                      </span>
                      <span>
                        Grasas <span className="num">{pickedFood.fat}g</span>
                      </span>
                    </div>
                  </div>

                  <div>
                    <label htmlFor={`${uid}-grams`} className="block text-xs text-muted mb-1">
                      Cantidad (gramos)
                    </label>
                    <div className="flex gap-2">
                      <input
                        id={`${uid}-grams`}
                        type="number"
                        inputMode="decimal"
                        value={gramsInput}
                        onChange={(e) => setGramsInput(e.target.value)}
                        className="num flex-1 rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-sm text-ink"
                      />
                      <button
                        type="button"
                        onClick={() => setGramsInput(String(pickedFood.servingG))}
                        className="rounded-xl bg-paper-3 px-3 py-2 text-xs font-semibold text-ink-2 hover:text-ink whitespace-nowrap"
                      >
                        1 ración (<span className="num">{pickedFood.servingG}g</span>)
                      </button>
                      <button
                        type="button"
                        onClick={() => setGramsInput('100')}
                        className="num rounded-xl bg-paper-3 px-3 py-2 text-xs font-semibold text-ink-2 hover:text-ink whitespace-nowrap"
                      >
                        100g
                      </button>
                    </div>
                  </div>

                  {(() => {
                    const g = Math.max(0, parseFloat(gramsInput.replace(',', '.')) || 0);
                    const f = g / 100;
                    return (
                      <div className="grid grid-cols-4 gap-2 text-center rounded-xl bg-paper-3 p-3 text-xs">
                        <div>
                          <p className="text-[11px] text-muted">Kcal</p>
                          <p className="num font-bold text-ink">{Math.round(pickedFood.kcal * f)}</p>
                        </div>
                        <div>
                          <p className="text-[11px] text-muted">Proteína</p>
                          <p className="num font-bold text-ok">
                            {(pickedFood.protein * f).toFixed(1)}g
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-muted">Carbos</p>
                          <p className="num font-bold text-warn">
                            {(pickedFood.carbs * f).toFixed(1)}g
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-muted">Grasas</p>
                          <p className="num font-bold text-info">
                            {(pickedFood.fat * f).toFixed(1)}g
                          </p>
                        </div>
                      </div>
                    );
                  })()}

                  <button
                    type="button"
                    onClick={handleConfirmFood}
                    className="w-full rounded-xl bg-ok py-3 text-sm font-bold text-ok-ink whitespace-nowrap transition-colors"
                  >
                    Añadir alimento
                  </button>
                </div>
              ) : (
                <>
                  <div className="relative">
                    <Search
                      className="w-4 h-4 text-muted absolute left-3 top-2.5"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Buscar alimento (arroz, pollo, plátano...)"
                      aria-label="Buscar alimento"
                      className="w-full rounded-xl bg-paper-3 border border-rule-strong pl-9 pr-3 py-2 text-sm text-ink"
                      autoFocus
                    />
                  </div>
                  <div className="overflow-y-auto space-y-1.5 pr-1 flex-1 min-h-[220px]">
                    {!query.trim() && favoriteFoods.length > 0 && (
                      <>
                        <p className="text-xs font-semibold text-warn px-1 pt-1">Favoritos</p>
                        {favoriteFoods.map((food) => (
                          <div
                            key={`fav-${food.id}`}
                            className="rounded-xl bg-paper-3 px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-ink truncate">{food.name}</p>
                              <div className="flex flex-wrap gap-x-2.5 text-[11px] text-muted mt-0.5">
                                <span>
                                  <span className="num">{food.kcal}</span> kcal
                                </span>
                                <span>
                                  Prot. <span className="num">{food.protein}g</span>
                                </span>
                                <span>
                                  Carbos <span className="num">{food.carbs}g</span>
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleSelectFood(food)}
                                className="rounded-lg bg-ok-soft px-2.5 py-1 text-xs font-semibold text-ok whitespace-nowrap"
                              >
                                Elegir
                              </button>
                              <button
                                type="button"
                                onClick={() => onToggleFavoriteFood(food.id)}
                                className="p-1.5 text-warn"
                                aria-label="Quitar favorito"
                              >
                                <Star className="w-4 h-4 fill-warn" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </>
                    )}

                    {!query.trim() && recentFoods.length > 0 && (
                      <>
                        <p className="text-xs font-semibold text-info px-1 pt-2">Recientes</p>
                        {recentFoods.map((food) => (
                          <div
                            key={`rec-${food.id}`}
                            className="rounded-xl bg-paper-3 px-3 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-ink truncate">{food.name}</p>
                              <div className="flex flex-wrap gap-x-2.5 text-[11px] text-muted mt-0.5">
                                <span>
                                  <span className="num">{food.kcal}</span> kcal
                                </span>
                                <span>
                                  Prot. <span className="num">{food.protein}g</span>
                                </span>
                                <span>
                                  Carbos <span className="num">{food.carbs}g</span>
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleSelectFood(food)}
                                className="rounded-lg bg-ok-soft px-2.5 py-1 text-xs font-semibold text-ok whitespace-nowrap"
                              >
                                Elegir
                              </button>
                              <button
                                type="button"
                                onClick={() => onToggleFavoriteFood(food.id)}
                                className="p-1.5 text-muted hover:text-warn"
                                aria-label="Marcar favorito"
                              >
                                <Star className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </>
                    )}

                    <p className="text-xs font-semibold text-muted px-1 pt-2">
                      {query.trim() ? 'Resultados' : 'Catálogo'}
                    </p>
                    {filteredFoods.map((food) => {
                      const isFav = favoriteFoodIds.includes(food.id);
                      return (
                        <div
                          key={food.id}
                          className="rounded-xl bg-paper-3 px-3 py-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-ink truncate">{food.name}</p>
                            <div className="flex flex-wrap gap-x-2.5 text-[11px] text-muted mt-0.5">
                              <span>
                                <span className="num">{food.kcal}</span> kcal
                              </span>
                              <span>
                                Prot. <span className="num">{food.protein}g</span>
                              </span>
                              <span>
                                Carbos <span className="num">{food.carbs}g</span>
                              </span>
                              <span>
                                Grasas <span className="num">{food.fat}g</span>
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleSelectFood(food)}
                              className="rounded-lg bg-ok-soft px-2.5 py-1 text-xs font-semibold text-ok whitespace-nowrap"
                            >
                              Elegir
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleFavoriteFood(food.id)}
                              className={`p-1.5 ${isFav ? 'text-warn' : 'text-muted hover:text-warn'}`}
                              aria-label="Favorito"
                            >
                              <Star
                                className={`w-4 h-4 ${isFav ? 'fill-warn' : ''}`}
                                aria-hidden="true"
                              />
                            </button>
                          </div>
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
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-ok-soft py-2.5 text-xs font-bold text-ok whitespace-nowrap transition-colors"
                    >
                      <ChefHat className="w-4 h-4" aria-hidden="true" />
                      Nuevo plato
                    </button>

                    {customRecipes.length === 0 ? (
                      <p className="text-xs text-muted text-center py-6">
                        Aún no has creado platos propios. Guarda tus desayunos o bowls habituales para añadirlos en 1 toque.
                      </p>
                    ) : (
                      customRecipes.map((rec) => (
                        <div key={rec.id} className="rounded-xl bg-paper-3 p-3 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-xs font-bold text-ink">{rec.name}</p>
                              <div className="flex flex-wrap gap-x-2.5 text-[11px] text-muted mt-0.5">
                                <span>
                                  <span className="num">{rec.kcal}</span> kcal
                                </span>
                                <span>
                                  Prot. <span className="num">{rec.protein}g</span>
                                </span>
                                <span>
                                  Carbos <span className="num">{rec.carbs}g</span>
                                </span>
                                <span>
                                  Grasas <span className="num">{rec.fat}g</span>
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onDeleteRecipe(rec.id)}
                              aria-label={`Eliminar plato ${rec.name}`}
                              className="p-1 text-muted hover:text-danger"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5">
                            {[0.5, 1, 1.5].map((mult) => (
                              <button
                                key={mult}
                                type="button"
                                onClick={() => handleAddRecipeToMeal(rec, mult)}
                                className="rounded-xl bg-ok-soft py-1.5 text-[11px] font-bold text-ok whitespace-nowrap"
                              >
                                Añadir <span className="num">{mult}×</span>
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
                      <span className="text-xs font-bold text-ink">Nuevo plato propio</span>
                      <button
                        type="button"
                        onClick={() => setBuildingRecipe(false)}
                        className="text-xs text-muted hover:text-ink whitespace-nowrap"
                      >
                        Volver
                      </button>
                    </div>
                    <input
                      type="text"
                      value={recipeName}
                      onChange={(e) => setRecipeName(e.target.value)}
                      placeholder="Nombre (ej. Porridge post-entreno)"
                      aria-label="Nombre del plato"
                      className="w-full rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-xs text-ink"
                    />

                    {recipeIngredients.length > 0 && (
                      <div className="rounded-xl bg-paper-3 p-2.5 space-y-1">
                        {recipeIngredients.map((ing, i) => (
                          <div key={i} className="flex justify-between text-[11px] text-ink-2">
                            <span>
                              {ing.name} (<span className="num">{ing.grams}g</span>)
                            </span>
                            <span className="num">{ing.kcal} kcal</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {recipeDraftFood ? (
                      <div className="rounded-xl bg-paper-3 p-3 space-y-2 border border-ok/35">
                        <div className="flex justify-between text-xs">
                          <span className="font-bold text-ink">{recipeDraftFood.name}</span>
                          <button
                            type="button"
                            onClick={() => setRecipeDraftFood(null)}
                            className="text-muted hover:text-ink whitespace-nowrap"
                          >
                            Cancelar
                          </button>
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="number"
                            value={recipeDraftGrams}
                            onChange={(e) => setRecipeDraftGrams(e.target.value)}
                            className="num flex-1 rounded-xl bg-paper-2 border border-rule-strong px-3 py-1.5 text-xs text-ink"
                            placeholder="gramos"
                            aria-label="Gramos del ingrediente"
                          />
                          <button
                            type="button"
                            onClick={handleAddIngredientToRecipe}
                            className="rounded-xl bg-ok px-3 py-1.5 text-xs font-bold text-ok-ink whitespace-nowrap"
                          >
                            Sumar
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
                          aria-label="Buscar ingrediente"
                          className="w-full rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-xs text-ink"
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
                              className="w-full text-left rounded-xl bg-paper-3 px-3 py-1.5 text-xs text-ink-2 hover:text-ink flex justify-between gap-2 whitespace-nowrap"
                            >
                              <span className="truncate">{f.name}</span>
                              <span className="num text-ok shrink-0">{f.kcal} kcal</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleSaveNewRecipe}
                      disabled={!recipeName.trim() || recipeIngredients.length === 0}
                      className="w-full rounded-xl bg-ok py-2.5 text-xs font-bold text-ok-ink whitespace-nowrap disabled:opacity-40"
                    >
                      Guardar plato (
                      <span className="num">
                        {Math.round(recipeIngredients.reduce((s, i) => s + i.kcal, 0))} kcal
                      </span>
                      )
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: QUICK ENTRY */}
            {modalMode === 'quick' && (
              <form onSubmit={handleConfirmQuick} className="space-y-3 overflow-y-auto flex-1 pr-0.5">
                <div>
                  <label htmlFor={`${uid}-q-name`} className="block text-xs text-muted mb-1">
                    Nombre
                  </label>
                  <input
                    id={`${uid}-q-name`}
                    type="text"
                    required
                    value={quickName}
                    onChange={(e) => setQuickName(e.target.value)}
                    placeholder="Ej. Menú del día / Gel energético"
                    className="w-full rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-sm text-ink"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor={`${uid}-q-kcal`} className="block text-xs text-muted mb-1">
                      Calorías (kcal)*
                    </label>
                    <input
                      id={`${uid}-q-kcal`}
                      type="number"
                      required
                      inputMode="numeric"
                      value={quickKcal}
                      onChange={(e) => setQuickKcal(e.target.value)}
                      className="num w-full rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-sm text-ink"
                    />
                  </div>
                  <div>
                    <label htmlFor={`${uid}-q-prot`} className="block text-xs text-muted mb-1">
                      Proteína (g)
                    </label>
                    <input
                      id={`${uid}-q-prot`}
                      type="number"
                      step="0.1"
                      inputMode="decimal"
                      value={quickProtein}
                      onChange={(e) => setQuickProtein(e.target.value)}
                      className="num w-full rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-sm text-ink"
                    />
                  </div>
                  <div>
                    <label htmlFor={`${uid}-q-carb`} className="block text-xs text-muted mb-1">
                      Carbos (g)
                    </label>
                    <input
                      id={`${uid}-q-carb`}
                      type="number"
                      step="0.1"
                      inputMode="decimal"
                      value={quickCarbs}
                      onChange={(e) => setQuickCarbs(e.target.value)}
                      className="num w-full rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-sm text-ink"
                    />
                  </div>
                  <div>
                    <label htmlFor={`${uid}-q-fat`} className="block text-xs text-muted mb-1">
                      Grasas (g)
                    </label>
                    <input
                      id={`${uid}-q-fat`}
                      type="number"
                      step="0.1"
                      inputMode="decimal"
                      value={quickFat}
                      onChange={(e) => setQuickFat(e.target.value)}
                      className="num w-full rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-sm text-ink"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-ok py-3 text-sm font-bold text-ok-ink whitespace-nowrap"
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
          className="fixed inset-0 z-50 bg-scrim flex items-end justify-center"
          onClick={() => setEditingMeal(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${uid}-edit-title`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl bg-paper-2 border-t border-rule-strong p-5 space-y-3.5 max-h-[85vh] overflow-y-auto safe-bottom"
          >
            <div className="flex items-center justify-between">
              <h3 id={`${uid}-edit-title`} className="text-base font-bold text-ink truncate">
                {editingMeal.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingMeal(null)}
                aria-label="Cerrar edición"
                className="p-2 rounded-full bg-paper-3 text-ink-2 hover:text-ink"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {editingMeal.grams !== undefined && (
              <div>
                <label htmlFor={`${uid}-edit-grams`} className="block text-xs text-muted mb-1">
                  Gramos
                </label>
                <input
                  id={`${uid}-edit-grams`}
                  type="number"
                  inputMode="decimal"
                  value={editGrams}
                  onChange={(e) => setEditGrams(e.target.value)}
                  className="num w-full rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-sm text-ink"
                />
              </div>
            )}

            <div>
              <label htmlFor={`${uid}-edit-cat`} className="block text-xs text-muted mb-1">
                Comida
              </label>
              <select
                id={`${uid}-edit-cat`}
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value as MealCategory)}
                className="w-full rounded-xl bg-paper-3 border border-rule-strong px-3 py-2 text-sm text-ink"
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
                className="rounded-xl bg-danger-soft px-4 py-3 text-xs font-bold text-danger whitespace-nowrap"
              >
                Eliminar
              </button>
              <button
                type="button"
                onClick={handleSaveEditedMeal}
                className="flex-1 rounded-xl bg-ok py-3 text-sm font-bold text-ok-ink whitespace-nowrap"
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
