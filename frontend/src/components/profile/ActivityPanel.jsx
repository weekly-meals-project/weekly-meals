// Real activity statistics from the user's own Firestore data (meals, plannings, reviews):
// stat tiles, a 4-week bar chart of planned meals, and the most recent menu entries.

import { useEffect, useMemo, useState } from "react";
import { Link } from "../../router";
import Icon from "../ui/Icon";
import {
  subscribeMeals,
  subscribePlannings,
  subscribeReviews,
} from "../../services/mealsService";
import { addDays, startOfWeek, toISO } from "../../utils/dates";
import { calculateMealNutrition } from "../../../../shared/nutrition.mjs";
import { listMealReferences } from "../../services/referenceService";

const SLOT_LABELS = { dejeuner: "Lunch", diner: "Dinner" };

export default function ActivityPanel({ uid }) {
  const [meals, setMeals] = useState([]);
  const [plannings, setPlannings] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [references, setReferences] = useState({ allergens: [], ingredients: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid) {
      setLoading(false);
      return undefined;
    }
    let pending = 4;
    let active = true;
    const settle = () => {
      pending -= 1;
      if (pending === 0) setLoading(false);
    };
    const unMeals = subscribeMeals(uid, (v) => { setMeals(v); settle(); });
    const unPlannings = subscribePlannings(uid, (v) => { setPlannings(v); settle(); });
    const unReviews = subscribeReviews(uid, (v) => { setReviews(v); settle(); });
    listMealReferences()
      .then((value) => { if (active) setReferences(value); settle(); })
      .catch(() => settle());
    return () => {
      active = false;
      unMeals(); unPlannings(); unReviews();
    };
  }, [uid]);

  const mealsById = useMemo(() => new Map(meals.map((m) => [m.id, m])), [meals]);

  const stats = useMemo(() => {
    const month = toISO(new Date()).slice(0, 7); // "YYYY-MM"
    const ratings = reviews.filter((r) => typeof r.rating === "number").map((r) => r.rating);
    const counts = new Map();
    for (const p of plannings) counts.set(p.mealId, (counts.get(p.mealId) || 0) + 1);
    let top = null;
    for (const [id, count] of counts) if (!top || count > top.count) top = { id, count };
    return {
      meals: meals.length,
      plannedThisMonth: plannings.filter((p) => (p.date || "").startsWith(month)).length,
      avgRating: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null,
      topMeal: top ? { name: mealsById.get(top.id)?.name, count: top.count } : null,
    };
  }, [meals, plannings, reviews, mealsById]);

  // Planned meals per week, for the last 4 weeks (current week first on the right).
  const weeks = useMemo(() => {
    const current = startOfWeek(new Date());
    return Array.from({ length: 4 }, (_, i) => {
      const start = addDays(current, (i - 3) * 7);
      const startISO = toISO(start);
      const endISO = toISO(addDays(start, 6));
      return {
        label: `W${startISO.slice(5).replace("-", "/")}`,
        count: plannings.filter((p) => p.date >= startISO && p.date <= endISO).length,
      };
    });
  }, [plannings]);
  const maxCount = Math.max(1, ...weeks.map((w) => w.count));

  const recent = useMemo(
    () => [...plannings].sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 5),
    [plannings]
  );
  const allergenName = (id) => references.allergens.find((item) => item.id === id)?.name || id;
  const mealNutrition = (meal) => {
    if (!meal) return { calories: null, proteinGrams: null, carbohydratesGrams: null, fatsGrams: null, fiberGrams: null };
    const details = Array.isArray(meal.ingredientDetails) ? meal.ingredientDetails : [];
    if (details.some((ingredient) => ingredient.quantityGrams != null)) {
      return calculateMealNutrition(details, new Map(references.ingredients.map((ingredient) => [ingredient.id, ingredient])));
    }
    return {
      calories: meal.calories ?? null,
      proteinGrams: meal.proteinGrams ?? null,
      carbohydratesGrams: meal.carbohydratesGrams ?? null,
      fatsGrams: meal.fatsGrams ?? null,
      fiberGrams: meal.fiberGrams ?? null,
    };
  };
  const mealAllergenIds = (meal) => [...new Set([
    ...(Array.isArray(meal?.allergenIds) ? meal.allergenIds : []),
    ...(Array.isArray(meal?.ingredientDetails)
      ? meal.ingredientDetails.flatMap((item) => Array.isArray(item?.allergenIds) ? item.allergenIds : [])
      : []),
  ])];

  if (loading) {
    return (
      <div>
        <h2 className="panel__title">My activity</h2>
        <p className="panel__sub">Loading your statistics…</p>
      </div>
    );
  }

  return (
    <div>
      <h2 className="panel__title">My activity</h2>
      <p className="panel__sub">An overview of everything you planned and rated.</p>

      <div className="pa-tiles">
        <div className="pa-tile"><b>{stats.meals}</b><span>Meals created</span></div>
        <div className="pa-tile"><b>{stats.plannedThisMonth}</b><span>Planned this month</span></div>
        <div className="pa-tile"><b>{stats.avgRating ? stats.avgRating.toFixed(1) : "—"}</b><span>Average rating given</span></div>
        <div className="pa-tile"><b className="pa-tile__top">{stats.topMeal ? stats.topMeal.name : "—"}</b><span>{stats.topMeal ? `Most cooked · ${stats.topMeal.count}×` : "Most cooked"}</span></div>
      </div>

      <div className="pa-cols">
        <div>
          <h3 className="pa-subtitle">Planned meals — last 4 weeks</h3>
          <div className="pa-chart" role="img" aria-label={`Planned meals per week: ${weeks.map((w) => `${w.label} ${w.count}`).join(", ")}`}>
            {weeks.map((w) => (
              <div key={w.label} className="pa-chart__bar">
                <b>{w.count}</b>
                <i style={{ height: `${Math.round((w.count / maxCount) * 100)}%` }} />
                <span>{w.label}</span>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h3 className="pa-subtitle">Recent menus</h3>
          <ul className="pa-recent">
            {recent.map((p) => (
              <li key={p.id}>
                {(() => {
                  const meal = mealsById.get(p.mealId);
                  const nutrition = mealNutrition(meal);
                  const allergenNames = mealAllergenIds(meal).map(allergenName).filter(Boolean);
                  return (
                    <>
                      <span className="date">{p.date}</span>
                      <span className="slot">{SLOT_LABELS[p.slot]}</span>
                      <span className="name">
                        <strong>{meal?.name || "Deleted meal"}</strong>
                        {meal ? (
                          <small className="pa-nutrition">
                            {nutrition.calories == null ? "Calories unavailable" : `${nutrition.calories} kcal`}
                            {" · "}{nutrition.proteinGrams == null ? "protein unavailable" : `${nutrition.proteinGrams} g protein`}
                            {" · "}{nutrition.carbohydratesGrams == null ? "glucides unavailable" : `${nutrition.carbohydratesGrams} g glucides`}
                            {" · "}{nutrition.fatsGrams == null ? "lipides unavailable" : `${nutrition.fatsGrams} g lipides`}
                            {" · "}{nutrition.fiberGrams == null ? "fibre unavailable" : `${nutrition.fiberGrams} g fibre`}
                          </small>
                        ) : <small className="pa-nutrition">Nutrition unavailable</small>}
                        {allergenNames.length > 0 && (
                          <small className="pa-allergens">Contains allergens: {allergenNames.join(", ")}</small>
                        )}
                      </span>
                    </>
                  );
                })()}
              </li>
            ))}
          </ul>
          {!recent.length && <p className="pa-empty">Nothing planned yet.</p>}
          <Link to="/calendar" className="link pa-link">Open the calendar</Link>
        </div>
      </div>

      {!plannings.length && !meals.length && (
        <div className="empty">
          <Icon name="chart" size={28} />
          <p>No activity yet. Add meals and plan your first week to see it here.</p>
          <Link to="/my-meals" className="link">Add your first meal</Link>
        </div>
      )}
    </div>
  );
}
