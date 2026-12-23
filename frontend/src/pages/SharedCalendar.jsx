import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import Icon from "../components/ui/Icon";
import { db } from "../firebase";
import { mealCategoryLabel, normalizeMealCategory } from "../data/mealCategories";
import { fromISO } from "../utils/dates";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const SLOTS = [["dejeuner", "Lunch"], ["diner", "Dinner"]];

export default function SharedCalendar() {
  const token = window.location.hash.slice(1);
  const [share, setShare] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    if (!token || !db) {
      setError("This calendar link is invalid or unavailable.");
      return undefined;
    }
    getDoc(doc(db, "calendarShares", token))
      .then((snapshot) => {
        if (!active) return;
        if (!snapshot.exists() || snapshot.data().public !== true) {
          setError("This shared calendar is unavailable.");
          return;
        }
        setShare(snapshot.data());
      })
      .catch((failure) => {
        console.error("Could not load shared calendar:", failure);
        if (active) setError("Could not load this shared calendar. Please try again later.");
      });
    return () => { active = false; };
  }, [token]);

  if (error) return <main className="container cal-shared"><div className="card"><Icon name="calendar" size={24} /><h1>Shared calendar unavailable</h1><p>{error}</p></div></main>;
  if (!share) return <main className="container cal-shared"><p role="status">Loading shared calendar…</p></main>;

  const weekStart = fromISO(share.weekStart);
  const weekLabel = `${weekStart.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${new Date(weekStart.getTime() + 6 * 86400000).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
  return (
    <main className="container cal-shared">
      <header><span><Icon name="calendar" size={18} /> Shared · read-only</span><h1>Weekly Meal Calendar</h1><p>{weekLabel}</p></header>
      {/* TP5 - Printing: a visible print action for guests without an account. */}
      <div className="cal-shared__actions no-print">
        <button type="button" className="btn btn--secondary" onClick={() => window.print()}><Icon name="printer" size={15} /> Print the menu</button>
      </div>
      <div className="cal-shared__days">
        {(share.days || []).map((day, index) => (
          <section className="cal-shared__day" key={day.date}>
            <h2>{DAYS[index] || fromISO(day.date).toLocaleDateString(undefined, { weekday: "long" })}<small>{fromISO(day.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</small></h2>
            {SLOTS.map(([slot, label]) => (
              <div className="cal-shared__slot" key={slot}>
                <h3>{label}</h3>
                {(day.slots?.[slot] || []).length ? day.slots[slot].map((meal, mealIndex) => (
                  <article key={`${meal.name}-${mealIndex}`}>
                    <strong>{meal.name}</strong>
                    <span className={`cat-chip cat-chip--${normalizeMealCategory(meal.category)}`}>{mealCategoryLabel(meal.category)}</span>
                    {typeof meal.calories === "number" && <small>{meal.calories} kcal</small>}
                    {typeof meal.proteinGrams === "number" && <small>{meal.proteinGrams} g protein</small>}
                    {typeof meal.carbohydratesGrams === "number" && <small>{meal.carbohydratesGrams} g glucides</small>}
                    {typeof meal.fatsGrams === "number" && <small>{meal.fatsGrams} g lipides</small>}
                    {typeof meal.fiberGrams === "number" && <small>{meal.fiberGrams} g fibre</small>}
                    {meal.ingredients?.length > 0 && <p>{meal.ingredients.join(", ")}</p>}
                  </article>
                )) : <p className="cal-shared__empty">No meal planned</p>}
              </div>
            ))}
          </section>
        ))}
      </div>
      <p className="cal-shared__note">This link provides view-only access. Changes cannot be made from this page.</p>
    </main>
  );
}
