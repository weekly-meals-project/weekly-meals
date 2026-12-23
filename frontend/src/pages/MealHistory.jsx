import { useEffect, useMemo, useState } from "react";
import Alert from "../components/ui/Alert";
import Icon from "../components/ui/Icon";
import MealImage from "../components/ui/MealImage";
import Spinner from "../components/ui/Spinner";
import { useAuth } from "../context/AuthContext";
import useGroupScope from "../hooks/useGroupScope";
import { Link } from "../router";
import { mealCategoryLabel, normalizeMealCategory } from "../data/mealCategories";
import { CATEGORIES, subscribeMeals, subscribePlannings } from "../services/mealsService";
import { fromISO, toISO } from "../utils/dates";

const PAGE_SIZE = 10;

const formatDate = (iso) => fromISO(iso).toLocaleDateString(undefined, {
  year: "numeric",
  month: "short",
  day: "numeric",
});

export default function MealHistory() {
  const { user } = useAuth();
  const { group, loading: groupLoading } = useGroupScope();
  const [meals, setMeals] = useState([]);
  const [plannings, setPlannings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!user) {
      setMeals([]);
      setPlannings([]);
      setLoading(false);
      return undefined;
    }
    if (groupLoading) {
      setLoading(true);
      return undefined;
    }

    let active = true;
    let mealsReady = false;
    let planningsReady = false;
    setLoading(true);
    setError("");

    const settle = (source) => {
      if (!active) return;
      if (source === "meals") mealsReady = true;
      else planningsReady = true;
      if (mealsReady && planningsReady) setLoading(false);
    };
    const handleError = (source, loadError) => {
      console.error(`Failed to load meal history ${source}:`, loadError);
      if (active) setError("Could not load your meal history. Check your connection and try again.");
      settle(source);
    };

    const unsubscribeMeals = subscribeMeals(
      user.uid,
      (nextMeals) => {
        if (active) setMeals(nextMeals);
        settle("meals");
      },
      (loadError) => handleError("meals", loadError),
      group?.id || null,
    );
    const unsubscribePlannings = subscribePlannings(
      user.uid,
      (nextPlannings) => {
        if (active) setPlannings(nextPlannings);
        settle("plannings");
      },
      (loadError) => handleError("plannings", loadError),
      group?.id || null,
    );

    return () => {
      active = false;
      unsubscribeMeals();
      unsubscribePlannings();
    };
  }, [user?.uid, group?.id, groupLoading, reloadKey]);

  const today = toISO(new Date());
  const rows = useMemo(() => {
    const mealsById = new Map(meals.map((meal) => [meal.id, meal]));
    const grouped = new Map();

    plannings.forEach((planning) => {
      if (!planning.mealId || !planning.date || planning.date > today) return;

      const meal = mealsById.get(planning.mealId);
      const current = grouped.get(planning.mealId) || {
        id: planning.mealId,
        name: meal?.name || "Deleted meal",
        imageUrl: meal?.imageUrl || meal?.image || "",
        category: normalizeMealCategory(meal?.category || planning.category),
        lastPlanned: planning.date,
        timesPlanned: 0,
      };

      current.timesPlanned += 1;
      if (planning.date > current.lastPlanned) current.lastPlanned = planning.date;
      grouped.set(planning.mealId, current);
    });

    return [...grouped.values()].sort((a, b) =>
      b.lastPlanned.localeCompare(a.lastPlanned)
      || b.timesPlanned - a.timesPlanned
      || a.name.localeCompare(b.name)
    );
  }, [meals, plannings, today]);

  const filteredRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesCategory = category === "all" || row.category === category;
      const matchesSearch = !term
        || row.name.toLowerCase().includes(term)
        || mealCategoryLabel(row.category).toLowerCase().includes(term);
      return matchesCategory && matchesSearch;
    });
  }, [rows, search, category]);

  const pageCount = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = filteredRows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const totalPastPlans = rows.reduce((total, row) => total + row.timesPlanned, 0);

  useEffect(() => setPage(1), [search, category]);

  if (loading) {
    return <main className="container meal-history"><p className="meal-history__loading"><Spinner /> Loading your meal history…</p></main>;
  }

  return (
    <main className="container meal-history">
      <header className="meal-history__header">
        <div>
          <span className="meal-history__eyebrow"><Icon name="clock" size={15} /> Meal history</span>
          <h1>{group ? "Your group’s planned meals" : "Your planned meals"}</h1>
          <p>Review meals from past calendar dates, when you last planned them, and how often they appeared.</p>
        </div>
        <Link to="/calendar" className="btn btn--primary"><Icon name="calendar" size={16} /> Open planner</Link>
      </header>

      {error ? (
        <section className="meal-history__error">
          <Alert type="error">{error}</Alert>
          <button type="button" className="btn btn--secondary" onClick={() => setReloadKey((key) => key + 1)}>Try again</button>
        </section>
      ) : (
        <>
          <div className="meal-history__summary" aria-live="polite">
            <strong>{rows.length}</strong> {rows.length === 1 ? "meal" : "meals"} planned across <strong>{totalPastPlans}</strong> past calendar entries
          </div>

          <section className="meal-history__panel" aria-label="Meal history list">
            <div className="meal-history__filters">
              <label className="meal-history__search">
                <span className="sr-only">Search meal history</span>
                <Icon name="search" size={16} />
                <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search meals…" />
              </label>
              <label className="meal-history__category">
                <span className="sr-only">Filter by category</span>
                <select value={category} onChange={(event) => setCategory(event.target.value)}>
                  <option value="all">All categories</option>
                  {CATEGORIES.map((item) => <option key={item} value={item}>{mealCategoryLabel(item)}</option>)}
                </select>
              </label>
            </div>

            {pageRows.length ? (
              <>
                <div className="meal-history__table-wrap">
                  <table className="meal-history__table">
                    <thead>
                      <tr><th scope="col">Meal</th><th scope="col">Category</th><th scope="col">Last planned</th><th scope="col">Times planned</th></tr>
                    </thead>
                    <tbody>
                      {pageRows.map((row) => (
                        <tr key={row.id}>
                          <td className="meal-history__meal" data-label="Meal">
                            <MealImage src={row.imageUrl} alt={row.name} category={row.category} className="meal-history__image" />
                            <span>{row.name}</span>
                          </td>
                          <td data-label="Category">
                            {row.category
                              ? <span className={`cat-chip cat-chip--${row.category}`}>{mealCategoryLabel(row.category)}</span>
                              : <span className="meal-history__muted">—</span>}
                          </td>
                          <td data-label="Last planned">{formatDate(row.lastPlanned)}</td>
                          <td data-label="Times planned">{row.timesPlanned}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <nav className="meal-history__pagination" aria-label="Meal history pages">
                  <button type="button" onClick={() => setPage(1)} disabled={currentPage === 1}>First</button>
                  <button type="button" onClick={() => setPage(Math.max(1, currentPage - 1))} disabled={currentPage === 1}>Previous</button>
                  <span>Page {currentPage} of {pageCount}</span>
                  <button type="button" onClick={() => setPage(Math.min(pageCount, currentPage + 1))} disabled={currentPage === pageCount}>Next</button>
                  <button type="button" onClick={() => setPage(pageCount)} disabled={currentPage === pageCount}>Last</button>
                </nav>
              </>
            ) : (
              <div className="meal-history__empty">
                <Icon name="clock" size={24} />
                <h2>{rows.length ? "No meals match these filters" : "No meal history yet"}</h2>
                <p>{rows.length ? "Try a different search or category." : "Meals you planned for past dates will appear here."}</p>
                {rows.length > 0 && <button type="button" className="btn btn--secondary" onClick={() => { setSearch(""); setCategory("all"); }}>Clear filters</button>}
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
