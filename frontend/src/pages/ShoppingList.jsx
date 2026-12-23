// Dedicated Shopping list page (TP5): the planned week's ingredients, grouped by store aisle,
// one checkbox per item, a 2/4/6 people selector and a saved checklist. Reuses the grocery
// helpers shared with the Calendar shopping dialog and the same checklist storage key.

import { useEffect, useMemo, useState } from "react";
import Alert from "../components/ui/Alert";
import Icon from "../components/ui/Icon";
import Spinner from "../components/ui/Spinner";
import { useAuth } from "../context/AuthContext";
import useGroupScope from "../hooks/useGroupScope";
import { useNotifications } from "../context/NotificationContext";
import { useToast } from "../context/ToastContext";
import { Link } from "../router";
import { subscribeMeals, subscribePlannings } from "../services/mealsService";
import { fromISO, startOfWeek, toISO, weekDates } from "../utils/dates";
import { collectGroceries, groupGroceries, quantityForServings, SERVING_OPTIONS } from "../utils/groceries";

const fmtLong = (iso) => fromISO(iso).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });

function balanceGroceryColumns(groups, columnCount) {
  const columns = Array.from({ length: columnCount }, () => ({ groups: [], items: 0 }));
  [...groups]
    .sort((a, b) => b.items.length - a.items.length)
    .forEach((group) => {
      const shortest = columns.reduce((best, column) =>
        column.items < best.items ? column : best
      );
      shortest.groups.push(group);
      shortest.items += group.items.length;
    });
  return columns.map((column) => column.groups);
}

export default function ShoppingList() {
  const { user } = useAuth();
  const { group, loading: groupLoading } = useGroupScope();
  const { notify } = useNotifications();
  const { showToast } = useToast();
  const [meals, setMeals] = useState([]);
  const [plannings, setPlannings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [servings, setServings] = useState(4);
  const [checked, setChecked] = useState([]);
  const [columnCount, setColumnCount] = useState(() => window.innerWidth <= 640 ? 1 : window.innerWidth <= 980 ? 2 : 3);

  const weekStartISO = toISO(startOfWeek(new Date()));
  const dates = useMemo(() => weekDates(fromISO(weekStartISO)), [weekStartISO]);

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
    let pending = 2;
    const settle = () => { pending -= 1; if (pending === 0) setLoading(false); };
    const unsubMeals = subscribeMeals(
      user.uid,
      (next) => { setMeals(next); settle(); },
      (error) => { console.error("Failed to load meals:", error); settle(); },
      group?.id || null,
    );
    const unsubPlannings = subscribePlannings(user.uid, (next) => { setPlannings(next); settle(); }, undefined, group?.id || null);
    return () => { unsubMeals(); unsubPlannings(); };
  }, [user?.uid, group?.id, groupLoading]);

  const mealsById = useMemo(() => new Map(meals.map((m) => [m.id, m])), [meals]);
  const items = useMemo(() => collectGroceries(plannings, dates, mealsById), [plannings, dates, mealsById]);
  const groups = useMemo(() => groupGroceries(items), [items]);
  const columns = useMemo(() => balanceGroceryColumns(groups, columnCount), [groups, columnCount]);
  const storageKey = user ? `mwm_grocery_${user.uid}_${weekStartISO}` : "";

  useEffect(() => {
    const updateColumns = () => setColumnCount(window.innerWidth <= 640 ? 1 : window.innerWidth <= 980 ? 2 : 3);
    window.addEventListener("resize", updateColumns);
    return () => window.removeEventListener("resize", updateColumns);
  }, []);

  useEffect(() => {
    if (!storageKey) return;
    setChecked([]);
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
      setChecked(Array.isArray(saved) ? saved.filter((item) => typeof item === "string") : []);
    } catch (error) {
      console.error("Could not load the saved checklist:", error);
      setChecked([]);
      showToast("Could not load the saved shopping checklist.", "error");
    }
  }, [storageKey]);

  const saveChecked = (next) => {
    setChecked(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch (error) {
      console.error("Could not save the checklist:", error);
      showToast("Could not save the shopping checklist.", "error");
      return;
    }
    notify({ title: "Shopping list updated", message: "Your shopping list for this week was updated.", type: "success", dedupeKey: "shopping-list" });
  };

  const toggle = (key) => saveChecked(checked.includes(key) ? checked.filter((value) => value !== key) : [...checked, key]);

  if (loading) return <main className="container shoplist"><p className="shoplist__loading"><Spinner /> Loading your shopping list…</p></main>;
  if (pageError) return <main className="container shoplist"><Alert type="error">{pageError}</Alert></main>;

  const checkedCount = items.filter((item) => checked.includes(item.name.toLowerCase())).length;

  return (
    <main className="container shoplist">
      <header className="shoplist__head">
        <div>
          <span className="shoplist__eyebrow"><Icon name="cart" size={15} /> Shopping list</span>
          <h1>Groceries for the week</h1>
          <p>{fmtLong(dates[0])} – {fmtLong(dates[6]).replace(/^\w+ /, "")}</p>
        </div>
        <div className="shoplist__controls">
          <label className="shoplist__servings">
            For
            <select value={servings} onChange={(event) => setServings(Number(event.target.value))} aria-label="Number of people">
              {SERVING_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
            people
          </label>
          <button type="button" className="btn btn--secondary" disabled={!checkedCount} onClick={() => saveChecked([])}>Uncheck all</button>
        </div>
      </header>

      <p className="shoplist__progress" role="status">
        <Icon name="check" size={14} /> {checkedCount}/{items.length} item{items.length === 1 ? "" : "s"} checked · {servings} servings per meal
      </p>

      {items.length ? (
        <div className="shoplist__groups" style={{ "--shop-columns": columnCount }}>
          {columns.map((column, columnIndex) => (
            <div key={columnIndex} className="shoplist__column">
              {column.map((group) => (
                <section key={group.id} className="card shoplist__group">
                  <h2>{group.label} <small>{group.items.filter((item) => checked.includes(item.name.toLowerCase())).length}/{group.items.length}</small></h2>
                  <ul>
                    {group.items.map((item) => {
                      const key = item.name.toLowerCase();
                      return (
                        <li key={key}>
                          <label className={checked.includes(key) ? "is-checked" : ""}>
                            <input type="checkbox" checked={checked.includes(key)} onChange={() => toggle(key)} />
                            <span>{item.name}</span>
                            <small>{quantityForServings(item, servings) != null ? `${quantityForServings(item, servings)} g` : "Quantity not set"}</small>
                            <Icon name={checked.includes(key) ? "check" : "plus"} size={13} />
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div className="card card--narrow shoplist__empty">
          <span className="card__icon"><Icon name="cart" size={22} /></span>
          <h2 className="card__title">Nothing to buy yet</h2>
          <p className="card__sub">Plan meals on your <Link to="/calendar">weekly calendar</Link> and their ingredients will appear here automatically.</p>
        </div>
      )}
      {items.length > 0 && plannings.length === 0 && <Alert type="info">Nothing is planned for this week yet.</Alert>}
    </main>
  );
}
