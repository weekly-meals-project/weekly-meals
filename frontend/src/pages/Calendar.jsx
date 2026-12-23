// Weekly / Daily meal planner (UC-04, UC-05, UC-07): 7 days x 2 slots (breakfast, dinner). A slot can
// hold several dishes, even several in the same category (e.g. two starters) — adding a meal never
// replaces an existing one. Includes random menu generation, PDF/PNG export, meal history and
// "add a meal to multiple days".

import { useEffect, useMemo, useRef, useState } from "react";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import Alert from "../components/ui/Alert";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import Icon from "../components/ui/Icon";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { db } from "../firebase";
import useGroupScope from "../hooks/useGroupScope";
import { Link } from "../router";
import {
  addPlanning,
  CATEGORIES,
  deletePlanning,
  SLOTS,
  subscribeMeals,
  subscribePlannings,
  subscribeReviews,
} from "../services/mealsService";
import { mealCategoryLabel, normalizeMealCategory } from "../data/mealCategories";
import { addDays, fromISO, isToday, startOfWeek, toISO, weekDates } from "../utils/dates";
import { useNotifications } from "../context/NotificationContext";
import { collectGroceries, groupGroceries, quantityForServings, SERVING_OPTIONS } from "../utils/groceries";
import { recordActivity } from "../services/activityLogService";

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DAY_INITIALS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const SLOT_LABELS = { dejeuner: "Lunch", diner: "Dinner" };
const SLOT_ICONS = { dejeuner: "sun", diner: "moon" };

const fmtDay = (iso) => fromISO(iso).toLocaleDateString("en-US", { month: "short", day: "2-digit" });
const fmtLong = (iso) => fromISO(iso).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "2-digit", year: "numeric" });

function mealFitsGroup(meal, requiredTagIds, blockedAllergenIds) {
  const tags = Array.isArray(meal.tagIds) ? meal.tagIds : [];
  const allergens = new Set([
    ...(Array.isArray(meal.allergenIds) ? meal.allergenIds : []),
    ...(Array.isArray(meal.ingredientDetails)
      ? meal.ingredientDetails.flatMap((item) => Array.isArray(item?.allergenIds) ? item.allergenIds : [])
      : []),
  ]);
  return requiredTagIds.every((id) => tags.includes(id))
    && !blockedAllergenIds.some((id) => allergens.has(id));
}

export default function Calendar() {
  const { user } = useAuth();
  const {
    group,
    requiredTagIds,
    blockedAllergenIds,
    loading: groupLoading,
    preferencesLoading,
    error: groupError,
  } = useGroupScope();
  const { showToast } = useToast();
  const { notify } = useNotifications();
  const [meals, setMeals] = useState([]);
  const [plannings, setPlannings] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");

  const [view, setView] = useState("weekly"); // "weekly" | "daily"
  const [todayScrollRequest, setTodayScrollRequest] = useState(0);
  const [weekStartISO, setWeekStartISO] = useState(() => toISO(startOfWeek(new Date())));
  const [dailyDateISO, setDailyDateISO] = useState(() => toISO(new Date()));
  const weekStart = useMemo(() => fromISO(weekStartISO), [weekStartISO]);
  const dates = useMemo(() => weekDates(weekStart), [weekStart]);
  const weekLabel = `${fmtDay(dates[0])} – ${fmtDay(dates[6])}, ${weekStart.getFullYear()}`;

  const [picker, setPicker] = useState(null); // { date, slot }
  const [editingPlanning, setEditingPlanning] = useState(null);
  const [pickerCategory, setPickerCategory] = useState("all");
  const [pickerSearch, setPickerSearch] = useState("");
  const [pickerError, setPickerError] = useState("");
  const [busy, setBusy] = useState(false);

  const [multiOpen, setMultiOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [randomConfirm, setRandomConfirm] = useState(false);
  // TP5 - Random mode: slots locked for this week, persisted per user ("date|slot" -> true).
  const [slotLocks, setSlotLocks] = useState({});
  const [removing, setRemoving] = useState(null); // { id, mealName }
  const [historySearch, setHistorySearch] = useState("");
  const [checkedGroceries, setCheckedGroceries] = useState([]);
  const [checkedGroceriesKey, setCheckedGroceriesKey] = useState("");
  const [shoppingVisible, setShoppingVisible] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [exportOpen, setExportOpen] = useState(false);
  const exportRef = useRef(null);
  const gridRef = useRef(null);
  const todayTargetRef = useRef(null);
  const groupRulesLoading = groupLoading || preferencesLoading;

  useEffect(() => {
    if (!user) {
      setMeals([]);
      setPlannings([]);
      setReviews([]);
      setLoading(false);
      return undefined;
    }

    if (groupLoading) {
      setLoading(true);
      return undefined;
    }

    let pending = 3;
    let mealsSettled = false;
    const settle = () => {
      pending -= 1;
      if (pending === 0) setLoading(false);
    };
    const settleMeals = () => {
      if (mealsSettled) return;
      mealsSettled = true;
      settle();
    };

    const unsubMeals = subscribeMeals(
      user.uid,
      (next) => { setMeals(next); settleMeals(); },
      (error) => { console.error("Failed to load calendar meals:", error); settleMeals(); },
      group?.id || null,
    );
    const unsubPlannings = subscribePlannings(user.uid, (next) => { setPlannings(next); settle(); }, undefined, group?.id || null);
    const unsubReviews = subscribeReviews(user.uid, (next) => { setReviews(next); settle(); });
    return () => { unsubMeals(); unsubPlannings(); unsubReviews(); };
  }, [user?.uid, groupLoading, group?.id]);

  // Close the export dropdown on outside click / Escape.
  useEffect(() => {
    if (!exportOpen) return undefined;
    const onDown = (e) => { if (!exportRef.current?.contains(e.target)) setExportOpen(false); };
    const onKey = (e) => e.key === "Escape" && setExportOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [exportOpen]);

  useEffect(() => {
    if (!todayScrollRequest) return undefined;
    const frame = window.requestAnimationFrame(() => {
      todayTargetRef.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "center",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [todayScrollRequest, weekStartISO, dailyDateISO, view]);

  const mealsById = useMemo(() => new Map(meals.map((m) => [m.id, m])), [meals]);
  const eligibleMeals = useMemo(
    () => meals.filter((meal) => mealFitsGroup(meal, requiredTagIds, blockedAllergenIds)),
    [meals, requiredTagIds, blockedAllergenIds],
  );
  const incompatiblePlans = useMemo(() => group
    ? plannings.filter((plan) => {
      const meal = mealsById.get(plan.mealId);
      return meal && !mealFitsGroup(meal, requiredTagIds, blockedAllergenIds);
    })
    : [], [group, plannings, mealsById, requiredTagIds, blockedAllergenIds]);

  const groceryItems = useMemo(() => collectGroceries(plannings, dates, mealsById), [plannings, dates, mealsById]);

  const shoppingStorageKey = user ? `mwm_grocery_${user.uid}_${dates[0]}` : "";
  const slotLocksKey = user ? `mwm_slotlocks_${user.uid}` : "";

  // Plannings grouped per "date|slot": a slot can hold several dishes, even in the same category.
  const bySlot = useMemo(() => {
    const map = new Map();
    for (const p of plannings) {
      const key = `${p.date}|${p.slot}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(p);
    }
    return map;
  }, [plannings]);

  // Average rating per mealId (reviews are 1..5 stars).
  const ratingByMeal = useMemo(() => {
    const acc = new Map();
    for (const r of reviews) {
      if (!r.mealId || typeof r.rating !== "number") continue;
      const list = acc.get(r.mealId) || [];
      list.push(r.rating);
      acc.set(r.mealId, list);
    }
    return new Map([...acc].map(([id, list]) => [id, list.reduce((a, b) => a + b, 0) / list.length]));
  }, [reviews]);

  useEffect(() => {
    if (!shoppingVisible || !shoppingStorageKey) return;
    try {
      const saved = JSON.parse(localStorage.getItem(shoppingStorageKey) || "[]");
      setCheckedGroceries(Array.isArray(saved) ? saved.filter((item) => typeof item === "string") : []);
    } catch (error) {
      console.error("Could not load saved grocery checklist:", error);
      setCheckedGroceries([]);
    }
    setCheckedGroceriesKey(shoppingStorageKey);
  }, [shoppingVisible, shoppingStorageKey]);

  useEffect(() => {
    if (!shoppingVisible || !shoppingStorageKey || checkedGroceriesKey !== shoppingStorageKey) return;
    try {
      localStorage.setItem(shoppingStorageKey, JSON.stringify(checkedGroceries));
    } catch (error) {
      console.error("Could not save grocery checklist:", error);
    }
  }, [checkedGroceries, checkedGroceriesKey, shoppingVisible, shoppingStorageKey]);

  useEffect(() => {
    if (!slotLocksKey) return;
    try {
      const saved = JSON.parse(localStorage.getItem(slotLocksKey) || "{}");
      setSlotLocks(saved && !Array.isArray(saved) ? saved : {});
    } catch (error) {
      console.error("Could not load the slot locks:", error);
      setSlotLocks({});
    }
  }, [slotLocksKey]);

  const isSlotLocked = (date, slot) => Boolean(slotLocks[`${dates[0]}|${date}|${slot}`]);

  const toggleSlotLock = (date, slot) => {
    const key = `${dates[0]}|${date}|${slot}`;
    setSlotLocks((current) => {
      const locked = !current[key];
      const next = locked ? { ...current, [key]: true } : omitLocked(current, key);
      try { if (slotLocksKey) localStorage.setItem(slotLocksKey, JSON.stringify(next)); } catch (error) { console.error("Could not save the slot locks:", error); }
      return next;
    });
  };

  const omitLocked = (map, key) => Object.fromEntries(Object.entries(map).filter(([existing]) => existing !== key));

  const cellOf = (date, slot) =>
    [...(bySlot.get(`${date}|${slot}`) || [])].sort(
      (a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category)
    );

  const shiftWeek = (n) => {
    setWeekStartISO(toISO(addDays(weekStart, 7 * n)));
    setDailyDateISO((date) => toISO(addDays(fromISO(date), 7 * n)));
  };
  const goToday = () => {
    const today = toISO(new Date());
    setWeekStartISO(toISO(startOfWeek(new Date())));
    setDailyDateISO(today);
    setTodayScrollRequest((request) => request + 1);
  };

  const openPicker = (date, slot) => {
    if (groupRulesLoading) return;
    setPicker({ date, slot });
    setPickerCategory("all");
    setPickerSearch("");
    setPickerError("");
  };

  const closePicker = () => {
    if (!busy) {
      setPicker(null);
      setEditingPlanning(null);
      setPickerError("");
    }
  };

  const place = async (meal) => {
    if (!picker || busy) return;
    if (!mealFitsGroup(meal, requiredTagIds, blockedAllergenIds)) {
      setPickerError("This meal no longer matches the group’s required tags and allergen rules.");
      return;
    }
    setBusy(true);
    setPickerError("");
    try {
      await addPlanning(user.uid, { mealId: meal.id, mealName: meal.name, date: picker.date, slot: picker.slot, category: normalizeMealCategory(meal.category) }, group?.id || null);
      if (editingPlanning) {
        await deletePlanning(editingPlanning.id, mealsById.get(editingPlanning.mealId)?.name, group?.id || null);
      }
      setPicker(null);
      setEditingPlanning(null);
      showToast(`“${meal.name}” was added to the calendar.`, "success");
      notify({ title: "Meal planned", message: `“${meal.name}” was added to ${picker.date}.`, type: "success" });
    } catch (error) {
      console.error("Failed to plan the meal:", error);
      const message = error.message || "Could not save this meal. Please try again.";
      setPickerError(message);
      showToast(message, "error");
    } finally {
      setBusy(false);
    }
  };

  const removePlanning = async () => {
    if (!removing || busy) return;
    setBusy(true);
    try {
      await deletePlanning(removing.id, removing.mealName, group?.id || null);
      setRemoving(null);
      showToast("Meal removed from the calendar.", "success");
    } catch (error) {
      console.error("Failed to remove the planning:", error);
      setRemoving(null);
      const message = "Could not remove this meal. Please try again.";
      setPageError(message);
      showToast(message, "error");
    } finally {
      setBusy(false);
    }
  };

  // Random menu (UC-07): fill every empty category cell of the displayed week, avoiding meals
  // served in the last 7 days when another choice is available.
  const generateRandomMenu = async () => {
    if (busy) return;
    setRandomConfirm(false);
    setBusy(true);
    setPageError("");
    setShoppingVisible(false);
    try {
      const today = new Date();
      const weekAgo = toISO(addDays(today, -7));
      const servedRecently = new Set(
        plannings.filter((p) => p.date >= weekAgo && p.date <= toISO(today)).map((p) => p.mealId)
      );
      const byCategory = new Map(CATEGORIES.map((category) => [
        category,
        eligibleMeals.filter((meal) => normalizeMealCategory(meal.category) === category),
      ]));
      let added = 0;
      let blockedSlots = 0;
      for (const date of dates) {
        for (const slot of SLOTS) {
          // TP5 - Random mode: a locked slot must remain unchanged during generation.
          if (isSlotLocked(date, slot)) continue;
          for (const category of CATEGORIES) {
            // Random mode only fills a category that has no dish yet in the slot; it never stacks.
            if ((bySlot.get(`${date}|${slot}`) || []).some((p) => p.category === category)) continue;
            const pool = byCategory.get(category) || [];
            if (!pool.length) {
              if (meals.some((meal) => normalizeMealCategory(meal.category) === category)) blockedSlots += 1;
              continue;
            }
            const fresh = pool.filter((m) => !servedRecently.has(m.id));
            const choice = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length ? fresh.length : pool.length))];
            await addPlanning(user.uid, { mealId: choice.id, mealName: choice.name, date, slot, category }, group?.id || null);
            servedRecently.add(choice.id); // avoid repeating it within the same generated week
            added += 1;
          }
        }
      }
      if (added) {
        notify({ title: "Weekly menu updated", message: `${added} empty slot${added > 1 ? "s" : ""} filled with a random meal.`, type: "success", dedupeKey: "weekly-menu" });
        if (blockedSlots) showToast(`${blockedSlots} empty slot${blockedSlots === 1 ? " was" : "s were"} skipped because no meal matched the group’s food rules.`, "warning", 6000);
      } else if (blockedSlots) {
        showToast("No meals match the group’s required tags and allergen rules, so the menu was left unchanged.", "warning", 6000);
      } else {
        showToast("No empty slots could be filled for this week.", "info");
      }
    } catch (error) {
      console.error("Failed to generate a random menu:", error);
      const message = error.message || "Could not generate the random menu. Some slots may have been filled — please try again.";
      setPageError(message);
      showToast(message, "error");
    } finally {
      setBusy(false);
    }
  };

  // TP5 - Random mode: replace every dish of ONE slot with new random meals of the same categories.
  // Dishes already served in the last 7 days are avoided when another choice exists.
  const regenerateSlot = async (date, slot) => {
    if (busy || groupRulesLoading || isSlotLocked(date, slot)) return;
    const cell = cellOf(date, slot);
    if (!cell.length) { openPicker(date, slot); return; }
    setBusy(true);
    setPageError("");
    setShoppingVisible(false);
    const today = new Date();
    const weekAgo = toISO(addDays(today, -7));
    try {
      const inSlot = new Set(cell.map((p) => p.mealId));
      const servedRecently = new Set(plannings.filter((p) => p.date >= weekAgo && p.date <= toISO(today)).map((p) => p.mealId));
      let replaced = 0;
      let blockedChoices = 0;
      for (const planning of cell) {
        const pool = eligibleMeals.filter((m) => normalizeMealCategory(m.category) === normalizeMealCategory(planning.category));
        if (!pool.length) {
          if (meals.some((meal) => normalizeMealCategory(meal.category) === normalizeMealCategory(planning.category))) blockedChoices += 1;
          continue;
        }
        const fresh = pool.filter((m) => !servedRecently.has(m.id) && !inSlot.has(m.id));
        const fallback = pool.filter((m) => !inSlot.has(m.id));
        const candidates = fresh.length ? fresh : fallback.length ? fallback : [];
        const choice = candidates[Math.floor(Math.random() * candidates.length)];
        if (!choice) continue;
        await addPlanning(user.uid, { mealId: choice.id, mealName: choice.name, date, slot, category: normalizeMealCategory(planning.category) }, group?.id || null);
        await deletePlanning(planning.id, mealsById.get(planning.mealId)?.name, group?.id || null);
        inSlot.delete(planning.mealId);
        inSlot.add(choice.id);
        servedRecently.add(choice.id);
        replaced += 1;
      }
      if (replaced) {
        notify({ title: "Weekly menu updated", message: `${replaced} meal${replaced > 1 ? "s" : ""} regenerated in your menu.`, type: "success", dedupeKey: "weekly-menu" });
        if (blockedChoices) showToast(`${blockedChoices} meal${blockedChoices === 1 ? " was" : "s were"} kept because no replacement matched the group’s food rules.`, "warning", 6000);
      } else if (blockedChoices) {
        showToast("No replacement matched the group’s required tags and allergen rules.", "warning", 6000);
      } else {
        showToast("Nothing to replace in this slot.", "success");
      }
    } catch (error) {
      console.error("Failed to regenerate the slot:", error);
      const message = error.message || "Could not regenerate this slot. Check the calendar — some meals may already have been replaced.";
      setPageError(message);
      showToast(message, "error");
    } finally {
      setBusy(false);
    }
  };

  /** "Modifier": deletes the planning row, then reopens the picker for the same slot —
      the user picks the replacement meal and nothing else changes. */
  const editPlanning = async (planning) => {
    if (busy) return;
    setEditingPlanning(planning);
    openPicker(planning.date, planning.slot);
  };

  const createShareLink = async () => {
    if (!user || !db || sharing) return;
    setSharing(true);
    setPageError("");
    try {
      const bytes = crypto.getRandomValues(new Uint8Array(24));
      const token = [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");
      const sharedDays = dates.map((date) => ({
        date,
        slots: Object.fromEntries(SLOTS.map((slot) => [
          slot,
          cellOf(date, slot).map((planning) => {
            const meal = mealsById.get(planning.mealId);
            return meal ? {
              name: meal.name || "Untitled meal",
              category: normalizeMealCategory(meal.category),
              calories: typeof meal.calories === "number" ? meal.calories : null,
              proteinGrams: typeof meal.proteinGrams === "number" ? meal.proteinGrams : null,
              carbohydratesGrams: typeof meal.carbohydratesGrams === "number" ? meal.carbohydratesGrams : null,
              fatsGrams: typeof meal.fatsGrams === "number" ? meal.fatsGrams : null,
              fiberGrams: typeof meal.fiberGrams === "number" ? meal.fiberGrams : null,
              ingredients: (Array.isArray(meal.ingredientDetails) && meal.ingredientDetails.length
                ? meal.ingredientDetails.map((item) => item?.quantityGrams
                  ? `${item.name} (${item.quantityGrams} g)`
                  : item?.name)
                : Array.isArray(meal.ingredients) ? meal.ingredients.map((item) => typeof item === "string" ? item : item?.name) : []
              ).filter(Boolean),
            } : null;
          }).filter(Boolean),
        ])),
      }));
      await setDoc(doc(db, "calendarShares", token), {
        ownerUid: user.uid,
        public: true,
        weekStart: dates[0],
        days: sharedDays,
        createdAt: serverTimestamp(),
      });
      await recordActivity("calendar_share", `Weekly calendar · ${dates[0]}`);
      const url = `${window.location.origin}/shared-calendar#${token}`;
      setShareUrl(url);
      notify({ title: "Menu shared", message: "A read-only link to your weekly menu is ready to send.", type: "success", dedupeKey: "menu-shared" });
    } catch (error) {
      console.error("Failed to create a read-only calendar link:", error);
      const message = "Could not create a share link. Please try again.";
      setPageError(message);
      showToast(message, "error");
    } finally {
      setSharing(false);
    }
  };

  const copyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast("Share link copied.", "success");
    } catch (error) {
      console.error("Could not copy the share link:", error);
      const message = "Could not copy the link. Select and copy it manually.";
      setPageError(message);
      showToast(message, "error");
    }
  };

  // Export the displayed planner as a PNG image (UC-05, "desirable" per the requirements).
  // html2canvas is lazily imported here so it is only downloaded when the user exports an image.
  const exportPNG = async () => {
    setExportOpen(false);
    if (!gridRef.current) return;
    setBusy(true);
    try {
      const { default: html2canvas } = await import("html2canvas");
      const canvas = await html2canvas(gridRef.current, { backgroundColor: "#faf7f1", scale: 2 });
      const link = document.createElement("a");
      link.download = `my-weekly-meals-${dates[0]}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } catch (error) {
      console.error("Failed to export as PNG:", error);
      const message = "Could not export the image. Please try the PDF export instead.";
      setPageError(message);
      showToast(message, "error");
    } finally {
      setBusy(false);
    }
  };

  const pickerMeals = useMemo(() => {
    const term = pickerSearch.trim().toLowerCase();
    return eligibleMeals
      .filter((m) => pickerCategory === "all" || normalizeMealCategory(m.category) === pickerCategory)
      .filter((m) => !term || (m.name || "").toLowerCase().includes(term))
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }, [eligibleMeals, pickerCategory, pickerSearch]);

  const historyToday = toISO(new Date());
  const historyRows = useMemo(() => {
    const term = historySearch.trim().toLowerCase();
    return [...plannings]
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
      .filter((p) => p.date && p.date <= historyToday)
      .filter((p) => !term || (mealsById.get(p.mealId)?.name || "").toLowerCase().includes(term));
  }, [plannings, historySearch, mealsById, historyToday]);

  if (loading) {
    return <main className="cal container"><p className="cal__loading">Loading your planner…</p></main>;
  }

  return (
    <main className="cal container">
      <section className="cal-panel">
        <header className="cal-top">
          <div>
            <span className="cal-eyebrow"><i aria-hidden="true" /> {group ? `${group.name} · Shared menu` : view === "weekly" ? "Weekly Planning Dashboard" : "Daily Planning Dashboard"}</span>
            <h1>{group ? "Family Weekly Menu" : view === "weekly" ? "Weekly Meal Planner" : "Daily Meal Planner"}</h1>
            <p className="cal-lead">
              {group
                ? "Everyone in your group sees and updates this same weekly menu. Group tags and allergens are checked for every meal."
                : view === "weekly"
                  ? "Plan your lunches and dinners for the full week, save recipes, and stay organized."
                  : `View ingredients, rate meals, and manage your menu for ${fmtLong(dailyDateISO)}.`}
            </p>
          </div>
          <div className="cal-controls">
            <div className="cal-weeknav" role="group" aria-label="Choose the week">
              <button type="button" onClick={() => shiftWeek(-1)} aria-label="Previous week">‹</button>
              <span className="cal-weeknav__label">
                <Icon name="calendar" size={15} />
                {view === "weekly" ? weekLabel : fmtLong(dailyDateISO)}
              </span>
              <button type="button" onClick={() => shiftWeek(1)} aria-label="Next week">›</button>
            </div>
            <button type="button" className="cal-today" onClick={goToday}>Today</button>
            <div className="cal-viewtoggle" role="tablist" aria-label="Calendar view">
              <button type="button" role="tab" aria-selected={view === "weekly"} className={view === "weekly" ? "is-on" : ""} onClick={() => setView("weekly")}>Weekly View</button>
              <button type="button" role="tab" aria-selected={view === "daily"} className={view === "daily" ? "is-on" : ""} onClick={() => setView("daily")}>Daily View</button>
            </div>
          </div>
        </header>

        <div className="cal-toolbar">
          <div className="cal-toolbar__left">
            <button type="button" className="cal-toolbtn" onClick={() => setRandomConfirm(true)} disabled={busy || groupRulesLoading}>
              <Icon name="grid" size={16} /> Generate Random Menu
            </button>
            <button type="button" className="cal-toolbtn" aria-expanded={shoppingVisible} onClick={() => setShoppingVisible(true)} disabled={busy}>
              <Icon name="leaf" size={16} /> Shopping List ({groceryItems.length})
            </button>
            <div className="cal-export" ref={exportRef}>
              <button type="button" className="cal-toolbtn" onClick={() => setExportOpen((o) => !o)} aria-expanded={exportOpen} disabled={busy}>
                <Icon name="download" size={16} /> Export Menu <Icon name="chevronDown" size={14} />
              </button>
              {exportOpen && (
                <div className="cal-export__menu" role="menu">
                  <button type="button" role="menuitem" onClick={() => { setExportOpen(false); window.print(); }}>
                    <Icon name="download" size={15} /> Export as PDF
                  </button>
                  <button type="button" role="menuitem" onClick={exportPNG}>
                    <Icon name="download" size={15} /> Export as PNG
                  </button>
                </div>
              )}
            </div>
            <button type="button" className="cal-toolbtn" onClick={() => setHistoryOpen(true)}>
              <Icon name="clock" size={16} /> Meal History
            </button>
            <button type="button" className="cal-toolbtn" onClick={createShareLink} disabled={sharing}>
              <Icon name="share" size={16} /> {sharing ? "Creating link…" : "Share read-only"}
            </button>
          </div>
          <button type="button" className="cal-multibtn" onClick={() => setMultiOpen(true)} disabled={busy || groupRulesLoading}>
            <Icon name="plus" size={16} /> Add Meal to Multiple Days
          </button>
        </div>

        {view === "daily" && (
          <div className="cal-daytabs" role="tablist" aria-label="Choose the day">
            {dates.map((iso) => (
              <button
                key={iso}
                type="button"
                role="tab"
                aria-selected={dailyDateISO === iso}
                className={`cal-daytab${dailyDateISO === iso ? " is-on" : ""}`}
                onClick={() => setDailyDateISO(iso)}
              >
                {fmtDay(iso)}
              </button>
            ))}
          </div>
        )}
      </section>

      {pageError && <Alert type="error" className="cal__alert">{pageError}</Alert>}
      {groupError && <Alert type="error" className="cal__alert">{groupError}</Alert>}
      {group && !groupRulesLoading && meals.length > 0 && !eligibleMeals.length && (
        <Alert type="warning" className="cal__alert">No meals in the shared library currently match everyone’s required tags and allergens.</Alert>
      )}
      {incompatiblePlans.length > 0 && (
        <Alert type="warning" className="cal__alert">
          Some existing shared meals no longer match the group’s food rules. Remove them or replace them with an eligible meal.
        </Alert>
      )}
      {shareUrl && <Alert type="success" className="cal__alert cal-share"><span>Read-only link: </span><input readOnly value={shareUrl} aria-label="Read-only calendar link" /><button type="button" onClick={copyShareLink}>Copy link</button></Alert>}

      {view === "weekly" ? (
        <div className="cal-week" ref={gridRef} aria-label="Weekly calendar">
          {dates.map((iso) => (
            <div
              key={iso}
              ref={isToday(iso) ? todayTargetRef : null}
              className={`cal-daycol${isToday(iso) ? " is-today" : ""}`}
            >
              <div className="cal-daycol__head">
                <span className="cal-daycol__name">{DAY_NAMES[(fromISO(iso).getDay() + 6) % 7].toUpperCase()}</span>
                <span className="cal-daycol__date">{fmtDay(iso)}</span>
                <span className="cal-daycol__count">
                  {cellOf(iso, "dejeuner").length + cellOf(iso, "diner").length} planned
                </span>
                <span className={`cal-daycol__dot${isToday(iso) ? " is-today" : ""}`} aria-hidden="true" />
              </div>
              <div className="cal-daycol__slots">
                {SLOTS.map((slot) => (
                  <SlotGroup
                    key={slot}
                    date={iso}
                    slot={slot}
                    cell={cellOf(iso, slot)}
                    mealsById={mealsById}
                    locked={isSlotLocked(iso, slot)}
                    busy={busy}
                    compact
                    onAdd={() => openPicker(iso, slot)}
                    onRemove={setRemoving}
                    onEdit={editPlanning}
                    onRegenerate={(slotArg) => regenerateSlot(iso, slotArg).catch((error) => console.error("Regenerate failed:", error))}
                    onToggleLock={() => toggleSlotLock(iso, slot)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="cal-daily" ref={gridRef} aria-label="Daily calendar">
          <div
            ref={isToday(dailyDateISO) ? todayTargetRef : null}
            className={`cal-daycol cal-daycol--daily${isToday(dailyDateISO) ? " is-today" : ""}`}
          >
            <div className="cal-daycol__head">
              <span className="cal-daycol__name">{DAY_NAMES[(fromISO(dailyDateISO).getDay() + 6) % 7].toUpperCase()}</span>
              <span className="cal-daycol__date">{fmtDay(dailyDateISO)}</span>
              <span className="cal-daycol__count">
                {cellOf(dailyDateISO, "dejeuner").length + cellOf(dailyDateISO, "diner").length} planned
              </span>
              <span className={`cal-daycol__dot${isToday(dailyDateISO) ? " is-today" : ""}`} aria-hidden="true" />
            </div>
            <div className="cal-daycol__slots">
              {SLOTS.map((slot) => (
                <SlotGroup
                  key={slot}
                  date={dailyDateISO}
                  slot={slot}
                  cell={cellOf(dailyDateISO, slot)}
                  mealsById={mealsById}
                  locked={isSlotLocked(dailyDateISO, slot)}
                  busy={busy}
                  onAdd={() => openPicker(dailyDateISO, slot)}
                  onRemove={setRemoving}
                  onEdit={editPlanning}
                  onRegenerate={(slotArg) => regenerateSlot(dailyDateISO, slotArg).catch((error) => console.error("Regenerate failed:", error))}
                  onToggleLock={() => toggleSlotLock(dailyDateISO, slot)}
                />
              ))}
            </div>
          </div>
        </div>
      )}


      {!meals.length && (
        <Alert type="info" className="cal__alert">
          You have no meals yet. <Link to="/my-meals">Add your first meals</Link> to start filling the planner.
        </Alert>
      )}
      <ShoppingListDialog
        open={shoppingVisible}
        items={groceryItems}
        checked={checkedGroceries}
        onToggle={(key) => setCheckedGroceries((current) => current.includes(key) ? current.filter((value) => value !== key) : [...current, key])}
        onClose={() => setShoppingVisible(false)}
      />

      {/* Meal picker: choose one of your meals for an empty category of the slot. */}
      {picker && (
        <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && closePicker()}>
          <div className="modal__panel cal-picker" role="dialog" aria-modal="true" aria-labelledby="picker-title">
            <h2 id="picker-title">Add a meal</h2>
            <p className="cal-picker__sub">
              {SLOT_LABELS[picker.slot]} · {fmtLong(picker.date)}
            </p>
            <div className="cal-picker__cats">
              <button type="button" className={pickerCategory === "all" ? "is-on" : ""} onClick={() => setPickerCategory("all")}>All</button>
              {CATEGORIES.map((c) => (
                <button key={c} type="button" className={pickerCategory === c ? "is-on" : ""} onClick={() => setPickerCategory(c)}>{mealCategoryLabel(c)}</button>
              ))}
            </div>
            <div className="field__control cal-picker__search">
              <input
                type="search"
                placeholder="Search a meal…"
                value={pickerSearch}
                autoFocus
                onChange={(e) => setPickerSearch(e.target.value)}
              />
            </div>
            {pickerError && <Alert type="error">{pickerError}</Alert>}
            <ul className="cal-picker__list">
              {pickerMeals.map((m) => (
                <li key={m.id}>
                  <button type="button" className="cal-picker__item" disabled={busy} onClick={() => place(m)}>
                    {m.imageUrl
                      ? <img src={m.imageUrl} alt="" className="cal-picker__thumb" referrerPolicy="no-referrer" />
                      : <span className="cal-picker__thumb cal-picker__thumb--empty" aria-hidden="true">{(m.name || "?").charAt(0).toUpperCase()}</span>}
                    <span className="cal-picker__name">{m.name}</span>
                    <span className={`cat-chip cat-chip--${normalizeMealCategory(m.category)}`}>{mealCategoryLabel(m.category)}</span>
                  </button>
                </li>
              ))}
            </ul>
            {!pickerMeals.length && (
              <p className="cal-picker__none">
                No matching meal. <Link to="/my-meals" onClick={closePicker}>Create one in My Meals</Link>.
              </p>
            )}
            <div className="modal__actions">
              <button type="button" className="btn btn--secondary" onClick={closePicker} disabled={busy}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      <MultiDayDialog
        open={multiOpen}
        busy={busy}
        uid={user?.uid}
        meals={eligibleMeals}
        dates={dates}
        groupId={group?.id || null}
        onClose={() => setMultiOpen(false)}
        onDone={(msg) => { setMultiOpen(false); notify({ title: "Weekly menu updated", message: msg, type: "success", dedupeKey: "weekly-menu" }); }}
        onError={(message) => { setPageError(message); showToast(message, "error"); }}
      />

      <ConfirmDialog
        open={randomConfirm}
        title={group ? "Generate a shared random menu?" : "Generate a random menu?"}
        message={`Empty slots of ${weekLabel} will be filled with eligible meals${group ? " that match every group member’s tags and avoid their allergens" : ""}. Meals served in the last 7 days are avoided when possible.`}
        confirmLabel="Generate"
        busy={busy}
        onConfirm={generateRandomMenu}
        onCancel={() => !busy && setRandomConfirm(false)}
      />

      <ConfirmDialog
        open={Boolean(removing)}
        title="Remove this meal?"
        message={removing?.mealName ? `“${removing.mealName}” will be removed from this slot.` : "This meal will be removed from this slot."}
        confirmLabel="Remove"
        busy={busy}
        onConfirm={removePlanning}
        onCancel={() => !busy && setRemoving(null)}
      />

      <HistoryDialog open={historyOpen} rows={historyRows} mealsById={mealsById} search={historySearch} onSearch={setHistorySearch} onClose={() => setHistoryOpen(false)} />
    </main>
  );
}

/** Shopping list (TP5): items grouped by store aisle, one checkbox per item and a servings
    selector (2, 4 or 6 people). The checked state is persisted by the parent Calendar. */
function ShoppingListDialog({ open, items, checked, onToggle, onClose }) {
  const [servings, setServings] = useState(4);
  if (!open) return null;
  const groups = groupGroceries(items);
  return (
    <div className="modal" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal__panel cal-shopping" role="dialog" aria-modal="true" aria-labelledby="shopping-title">
        <div className="cal-shopping__head">
          <div>
            <h2 id="shopping-title">Shopping list</h2>
            <p className="cal-picker__sub">Check off items as you add them to your basket. Your checklist is saved on this device.</p>
          </div>
          <label className="cal-shopping__servings">
            For
            <select value={servings} onChange={(event) => setServings(Number(event.target.value))} aria-label="Number of people">
              {SERVING_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
            people
          </label>
        </div>
        {groups.length ? (
          <div className="cal-shopping__groups">
            {groups.map((group) => (
              <section key={group.id} className="cal-shopping__group">
                <h3>{group.label} <small>{group.items.filter((item) => checked.includes(item.name.toLowerCase())).length}/{group.items.length}</small></h3>
                <ul>
                  {group.items.map((item) => {
                    const key = item.name.toLowerCase();
                    const quantity = quantityForServings(item, servings);
                    return <li key={key}><label><input type="checkbox" checked={checked.includes(key)} onChange={() => onToggle(key)} /><span>{item.name}</span><small>{quantity != null ? `${quantity} g` : "Quantity not set"}</small></label></li>;
                  })}
                </ul>
              </section>
            ))}
          </div>
        ) : <p className="cal-picker__none">No ingredients are listed in meals planned for this week.</p>}
        <div className="modal__actions"><button type="button" className="btn btn--primary" onClick={onClose}>Done</button></div>
      </section>
    </div>
  );
}

/** Breakfast/Dinner group inside a day column of the weekly view. A slot can hold several dishes,
    even several in the same category — adding never replaces an existing meal. */
function SlotGroup({ date, slot, cell, mealsById, locked = false, busy = false, compact = false, onAdd, onRemove, onEdit, onRegenerate, onToggleLock }) {
  const [expanded, setExpanded] = useState(false);
  const visibleCell = compact && !expanded ? cell.slice(0, 1) : cell;
  return (
    <div className={`cal-slotgroup${locked ? " is-locked" : ""}`}>
      <div className="cal-slotgroup__head">
        <span className="cal-slotgroup__label"><Icon name={SLOT_ICONS[slot]} size={13} /> {SLOT_LABELS[slot].toUpperCase()}</span>
        <span className={`cal-slotgroup__status${cell.length ? "" : " is-empty"}`}>
          {cell.length ? `${cell.length} meal${cell.length > 1 ? "s" : ""}` : "EMPTY"}
        </span>
      </div>
      {/* TP5 - Random mode: regenerate or lock/unlock this slot. A locked slot never changes. */}
      {onRegenerate && (
        <div className="cal-slotgroup__tools">
          <button
            type="button"
            className="cal-slottool"
            title={locked ? "This slot is locked and will not change" : "Generate new meals for this slot"}
            aria-label={locked ? `${SLOT_LABELS[slot]} of ${fmtDay(date)}: locked — unlock to regenerate` : `Regenerate the ${SLOT_LABELS[slot]} slot of ${fmtDay(date)}`}
            disabled={busy || locked}
            onClick={() => onRegenerate(slot)}
          >
            <Icon name="refresh" size={13} /> Regenerate
          </button>
          {onToggleLock && (
            <button
              type="button"
              className={`cal-slottool cal-slottool--lock${locked ? " is-locked" : ""}`}
              aria-pressed={locked}
              aria-label={locked ? `Unlock the ${SLOT_LABELS[slot]} slot of ${fmtDay(date)}` : `Lock the ${SLOT_LABELS[slot]} slot of ${fmtDay(date)}`}
              disabled={busy}
              onClick={onToggleLock}
            >
              <Icon name={locked ? "close" : "lock"} size={13} /> {locked ? "Locked" : "Lock"}
            </button>
          )}
        </div>
      )}
      {visibleCell.map((p) => {
        const meal = mealsById.get(p.mealId);
        return (
          <div key={p.id} className={`cal-slotmeal${compact ? " cal-slotmeal--compact" : ""} cal-slotmeal--${normalizeMealCategory(p.category)}`}>
            <span className="cal-slotmeal__thumb" aria-hidden="true">
              <span>{(meal?.name || "?").charAt(0).toUpperCase()}</span>
              {meal?.imageUrl && <img src={meal.imageUrl} alt="" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.hidden = true; }} />}
            </span>
            {!compact && <span className="cal-slotmeal__name" title={meal ? meal.name : "Deleted meal"}>{meal ? meal.name : "Deleted meal"}</span>}
            {!compact && (
              <span className="cal-slotmeal__actions">
                {onEdit && (
                  <button type="button" className="cal-slotmeal__remove" disabled={busy} title="Replace this meal" aria-label={`Edit ${meal ? meal.name : "this meal"}`} onClick={() => onEdit(p)}>
                    <Icon name="edit" size={11} />
                  </button>
                )}
                <button type="button" className="cal-slotmeal__remove" disabled={busy} onClick={() => onRemove({ id: p.id, mealName: meal?.name })} aria-label={`Remove ${meal ? meal.name : "this meal"}`}>
                  <Icon name="close" size={11} />
                </button>
              </span>
            )}
          </div>
        );
      })}
      {compact && cell.length > 1 && (
        <button type="button" className="cal-see-more" onClick={() => setExpanded((value) => !value)}>
          {expanded ? "Show less" : `See ${cell.length - 1} more`}
        </button>
      )}
      <button type="button" className="cal-addtile" onClick={onAdd}>
        <span className="cal-addtile__plus" aria-hidden="true"><Icon name="plus" size={16} /></span>
        + Add Meal
      </button>
    </div>
  );
}

/** Breakfast/Dinner card of the daily view: image, rating, description and key ingredients. */
function DailySlotCard({ slot, date, cell, mealsById, ratingByMeal, busy = false, onAdd, onRemove, onEdit }) {
  return (
    <div className="cal-mealcard">
      <div className="cal-mealcard__head">
        <span className="cal-mealcard__label"><Icon name={SLOT_ICONS[slot]} size={14} /> {SLOT_LABELS[slot].toUpperCase()}</span>
      </div>
      {cell.length === 0 && (
        <button type="button" className="cal-addtile cal-addtile--lg" onClick={onAdd}>
          <span className="cal-addtile__plus" aria-hidden="true"><Icon name="plus" size={20} /></span>
          + Add Meal
        </button>
      )}
      {cell.map((p) => {
        const meal = mealsById.get(p.mealId);
        const rating = ratingByMeal.get(p.mealId);
        const ingredients = Array.isArray(meal?.ingredients) ? meal.ingredients.filter(Boolean) : [];
        return (
          <article key={p.id} className="cal-meal">
            <div className="cal-meal__media">
              {meal?.imageUrl
                ? <img src={meal.imageUrl} alt={meal.name} referrerPolicy="no-referrer" />
                : <div className="cal-meal__placeholder" aria-hidden="true">{(meal?.name || "?").charAt(0).toUpperCase()}</div>}
              {typeof rating === "number" && (
                <span className="cal-meal__badge cal-meal__badge--rating"><Icon name="star" size={12} /> {rating.toFixed(1)}/5</span>
              )}
            </div>
            <div className="cal-meal__meta">
              <span className={`cat-chip cat-chip--${normalizeMealCategory(p.category)}`}>{mealCategoryLabel(p.category)}</span>
              <h3>{meal ? meal.name : "Deleted meal"}</h3>
              {meal?.description && <p className="cal-meal__desc">{meal.description}</p>}
              {ingredients.length > 0 && (
                <>
                  <p className="cal-meal__ingr-label">KEY INGREDIENTS</p>
                  <div className="cal-meal__ingr">
                    {ingredients.slice(0, 6).map((ing, i) => <span key={`${ing}-${i}`} className="cal-meal__chip">{ing}</span>)}
                  </div>
                </>
              )}
              <div className="cal-meal__actions">
                {onEdit && <button type="button" className="link-button" disabled={busy} onClick={() => onEdit(p)}>Edit</button>}
                <button type="button" className="link-button" disabled={busy} onClick={() => onRemove({ id: p.id, mealName: meal?.name })}>Remove</button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

/** "Add Meal to Multiple Days": pick a meal, a slot and the days of the displayed week.
    The meal is added to every selected day — it never replaces what is already planned. */
function MultiDayDialog({ open, busy, uid, meals, dates, groupId, onClose, onDone, onError }) {
  const [mealId, setMealId] = useState("");
  const [slot, setSlot] = useState("dejeuner");
  const [search, setSearch] = useState("");
  const [days, setDays] = useState([]);

  useEffect(() => {
    if (open) { setMealId(""); setSearch(""); setDays([]); }
  }, [open]);

  if (!open) return null;

  const meal = meals.find((m) => m.id === mealId);
  const term = search.trim().toLowerCase();
  const matches = meals
    .filter((m) => !term || (m.name || "").toLowerCase().includes(term))
    .sort((a, b) => (a.name || "").localeCompare(b.name || ""));

  const toggleDay = (iso) => setDays((cur) => (cur.includes(iso) ? cur.filter((d) => d !== iso) : [...cur, iso]));

  const run = async (meal) => {
    const daySet = new Set(days);
    try {
      for (const date of dates) {
        if (!daySet.has(date)) continue;
        await addPlanning(uid, { mealId: meal.id, mealName: meal.name, date, slot, category: meal.category }, groupId);
      }
      onDone(`“${meal.name}” planned on ${daySet.size} day${daySet.size > 1 ? "s" : ""}.`);
    } catch (error) {
      console.error("Failed to plan the meal on multiple days:", error);
      onError(error.message || "Could not plan the meal on every selected day. Please check the calendar and try again.");
    }
  };

  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal__panel cal-multi" role="dialog" aria-modal="true" aria-labelledby="multi-title">
        <h2 id="multi-title">Add meal to multiple days</h2>

        {!meal && (
          <>
            <div className="field__control cal-picker__search">
              <input type="search" placeholder="Search a meal…" value={search} autoFocus onChange={(e) => setSearch(e.target.value)} />
            </div>
            <ul className="cal-picker__list">
              {matches.map((m) => (
                <li key={m.id}>
                  <button type="button" className="cal-picker__item" onClick={() => setMealId(m.id)}>
                    {m.imageUrl
                      ? <img src={m.imageUrl} alt="" className="cal-picker__thumb" referrerPolicy="no-referrer" />
                      : <span className="cal-picker__thumb cal-picker__thumb--empty" aria-hidden="true">{(m.name || "?").charAt(0).toUpperCase()}</span>}
                    <span className="cal-picker__name">{m.name}</span>
                    <span className={`cat-chip cat-chip--${normalizeMealCategory(m.category)}`}>{mealCategoryLabel(m.category)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        {meal && (
          <>
            <div className="cal-multi__meal">
              <span className="cal-picker__name">{meal.name}</span>
              <span className={`cat-chip cat-chip--${normalizeMealCategory(meal.category)}`}>{mealCategoryLabel(meal.category)}</span>
              <button type="button" className="link-button" onClick={() => setMealId("")}>Change</button>
            </div>
            <div className="cal-multi__slots" role="radiogroup" aria-label="Meal slot">
              {SLOTS.map((s) => (
                <button key={s} type="button" role="radio" aria-checked={slot === s} className={`cal-multi__slot${slot === s ? " is-on" : ""}`} onClick={() => setSlot(s)}>
                  <Icon name={SLOT_ICONS[s]} size={15} /> {SLOT_LABELS[s]}
                </button>
              ))}
            </div>
            <p className="cal-multi__hint">Choose the days of the displayed week ({SLOT_LABELS[slot]}) — the meal is added, never replaced:</p>
            <div className="cal-multi__days">
              {dates.map((iso) => (
                <label key={iso} className={`cal-multi__day${days.includes(iso) ? " is-on" : ""}`}>
                  <input type="checkbox" checked={days.includes(iso)} onChange={() => toggleDay(iso)} />
                  <span>{fmtDay(iso)}</span>
                </label>
              ))}
            </div>
            <div className="modal__actions">
              <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy}>Cancel</button>
              <button type="button" className="btn btn--primary" onClick={() => meal && days.length && run(meal)} disabled={busy || !days.length}>
                Plan on {days.length || "0"} day{days.length === 1 ? "" : "s"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Past plannings, newest first, with a search box. */
function HistoryDialog({ open, rows, mealsById, search, onSearch, onClose }) {
  if (!open) return null;
  return (
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal__panel cal-history" role="dialog" aria-modal="true" aria-labelledby="history-title">
        <h2 id="history-title">Meal history</h2>
        <div className="field__control cal-picker__search">
          <input type="search" placeholder="Search by meal name…" value={search} autoFocus onChange={(e) => onSearch(e.target.value)} />
        </div>
        <ul className="cal-history__list">
          {rows.map((p) => {
            const meal = mealsById.get(p.mealId);
            return (
              <li key={p.id}>
                <span className="cal-history__date">{p.date}</span>
                <span className="cal-history__slot">{SLOT_LABELS[p.slot]}</span>
                <span className={`cat-chip cat-chip--${normalizeMealCategory(p.category)}`}>{mealCategoryLabel(p.category)}</span>
                <span className="cal-history__name">{meal ? meal.name : "Deleted meal"}</span>
              </li>
            );
          })}
        </ul>
        {!rows.length && <p className="cal-picker__none">No past planned meals match your search.</p>}
        <div className="modal__actions">
          <button type="button" className="btn btn--secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
