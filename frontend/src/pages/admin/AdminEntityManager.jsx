import { useEffect, useMemo, useState } from "react";
import Alert from "../../components/ui/Alert";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import Icon from "../../components/ui/Icon";
import MealImage from "../../components/ui/MealImage";
import { ADMIN_ENTITY_CONFIG } from "../../data/adminEntities";
import { mealCategoryLabel } from "../../data/mealCategories";
import AdminEntityForm from "./AdminEntityForm";
import { useNotifications } from "../../context/NotificationContext";
import { useToast } from "../../context/ToastContext";

const PAGE_SIZE = 5;

function normalizeIngredientName(name) {
  return String(name || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, " ");
}

function ingredientNameDistance(left, right) {
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= right.length; column += 1) {
      current[column] = Math.min(
        current[column - 1] + 1,
        previous[column] + 1,
        previous[column - 1] + (left[row - 1] === right[column - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[right.length];
}

function hasSimilarIngredientName(left, right) {
  const length = Math.max(left.length, right.length);
  return left === right || (length >= 5 && 1 - ingredientNameDistance(left, right) / length >= 0.82);
}

export default function AdminEntityManager({ entity, records, lookupData, onSave, onDelete, onCreateReference, onRefresh, refreshBusy = false, createSignal, onCreateHandled }) {
  const { showToast } = useToast();
  const config = ADMIN_ENTITY_CONFIG[entity];
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(undefined);
  const [removing, setRemoving] = useState(null);
  const { notify } = useNotifications();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const pageSize = entity === "ingredients" ? 10 : PAGE_SIZE;
  useEffect(() => {
    if (createSignal) {
      setEditing(null);
      onCreateHandled();
    }
  }, [createSignal, onCreateHandled]);
  const options = config.filterKey
    ? [...new Set(records.map((record) => record[config.filterKey]).filter(Boolean))].sort()
    : [];
  const filtered = useMemo(() => records.filter((record) => {
    const ingredientTerms = entity === "ingredients"
      ? [...(Array.isArray(record.tags) ? record.tags : []), ...(Array.isArray(record.allergens) ? record.allergens : [])]
      : [];
    const text = `${record.name || ""} ${record.description || ""} ${record.category || ""} ${record.categoryName || ""} ${ingredientTerms.join(" ")}`.toLowerCase();
    return (!query || text.includes(query.toLowerCase())) && (!filter || !config.filterKey || record[config.filterKey] === filter);
  }), [records, query, filter, config.filterKey, entity]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const shown = filtered.slice((page - 1) * pageSize, page * pageSize);
  const caloriesConfigured = records.filter((record) => record.caloriesPer100g != null && record.caloriesPer100g !== "").length;
  const proteinConfigured = records.filter((record) => record.proteinPer100g != null && record.proteinPer100g !== "").length;
  const carbohydratesConfigured = records.filter((record) => record.carbohydratesPer100g != null && record.carbohydratesPer100g !== "").length;
  const fatsConfigured = records.filter((record) => record.fatsPer100g != null && record.fatsPer100g !== "").length;
  const fiberConfigured = records.filter((record) => record.fiberPer100g != null && record.fiberPer100g !== "").length;

  const save = async (record) => {
    if (entity !== "meals") {
      const name = entity === "ingredients" ? normalizeIngredientName(record.name) : record.name.trim().toLowerCase();
      const match = records.find((item) => {
        if (item.id === record.id) return false;
        const existingName = entity === "ingredients" ? normalizeIngredientName(item.name) : String(item.name || "").trim().toLowerCase();
        return entity === "ingredients" ? hasSimilarIngredientName(name, existingName) : name === existingName;
      });
      if (match) {
        if (entity === "ingredients" && name !== normalizeIngredientName(match.name)) {
          throw new Error(`A similar ingredient already exists: “${match.name}”.`);
        }
        throw new Error(`A ${config.singular.toLowerCase()} with this name already exists.`);
      }
    }
    const existing = Boolean(record.id);
    await onSave(entity, record);
    notify({
      audience: "admin",
      title: existing ? `${config.singular} ${entity === "meals" ? "modified" : "updated"}` : `New ${config.singular.toLowerCase()} added`,
      message: `“${record.name}” was ${existing ? "updated" : "added"} in the ${config.title.toLowerCase()} list.`,
      type: existing ? "info" : "success",
    });
    setMessage({ type: "success", text: `${config.singular} ${existing ? "updated" : "added"} successfully.` });
    setPage(1);
  };
  const remove = async () => {
    setBusy(true);
    try {
      await onDelete(entity, removing.id);
      notify({ audience: "admin", title: `${config.singular} deleted`, message: `“${removing.name || removing.id}” was removed.`, type: "warning" });
      setMessage({ type: "success", text: `${config.singular} deleted successfully.` });
      setRemoving(null);
      if (shown.length === 1 && page > 1) setPage(page - 1);
    } catch (error) {
      const errorText = error.message || `Could not delete ${config.singular.toLowerCase()}.`;
      setMessage({ type: "error", text: errorText });
      showToast(errorText, "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {message && <Alert type={message.type} className="ad-feedback">{message.text}</Alert>}
      <section className="ad-panel">
        <header className="ad-panel__head ad-entity-head">
          <h2>{config.title} <span className="ad-count">{records.length}</span></h2>
          <div className="ad-entity-head__actions">
            {entity === "ingredients" && onRefresh && (
              <button type="button" className="btn btn--secondary" disabled={refreshBusy} onClick={onRefresh}>
                <Icon name="refresh" size={15} /> {refreshBusy ? "Refreshing..." : "Refresh ingredient information"}
              </button>
            )}
            <button type="button" className="btn btn--primary" onClick={() => setEditing(null)}><Icon name="plus" size={15} /> Add {config.singular}</button>
          </div>
        </header>
        <div className="ad-entity-tools">
          <label className="field__control ad-entity-search">
            <Icon name="search" size={16} />
            <input type="search" placeholder={config.search} value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} aria-label={config.search} />
          </label>
          {config.filterLabel && <label className="ad-entity-filter">{config.filterLabel}
            <select value={filter} onChange={(event) => { setFilter(event.target.value); setPage(1); }}>
              <option value="">All</option>
              {options.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>}
        </div>
        {entity === "ingredients" && (
          <div className="ad-ingredients-summary">
            <p><b>Ingredient nutrition</b><span>Set values per 100 g. Meal totals are calculated automatically from the quantities used.</span></p>
            <div className="ad-ingredients-summary__coverage" aria-label="Nutrition data coverage">
              <span><b>{caloriesConfigured}/{records.length}</b> with calories</span>
              <span><b>{proteinConfigured}/{records.length}</b> with protein</span>
              <span><b>{carbohydratesConfigured}/{records.length}</b> with glucides</span>
              <span><b>{fatsConfigured}/{records.length}</b> with lipides</span>
              <span><b>{fiberConfigured}/{records.length}</b> with fibre</span>
            </div>
          </div>
        )}
        <div className={`ad-tablewrap${entity === "ingredients" ? " ad-tablewrap--ingredients" : ""}`}>
          <table className={`ad-table${entity === "ingredients" ? " ad-table--ingredients" : ""}`}>
            <thead><tr>{config.columns.map((column) => <th key={column.key}>{column.label}</th>)}</tr></thead>
            <tbody>
              {shown.map((record) => (
                <tr key={record.id}>
                  {config.columns.map((column) => (
                    <td
                      key={column.key}
                      data-label={entity === "ingredients" ? column.label : undefined}
                      className={entity === "ingredients" ? `ad-ingredient-cell ad-ingredient-cell--${column.key}` : undefined}
                    >
                      {column.key === "image" && entity === "meals" ? (
                        <MealImage src={record.image || record.imageUrl} alt={record.name} category={record.category} className="meal-image--thumb" />
                      ) : entity === "ingredients" && column.key === "name" ? (
                        <div className="ad-ingredient-nameblock">
                          <strong className="ad-ingredient-name">{record.name}</strong>
                          {record.description && <span className="ad-ingredient-description" title={record.description}>{record.description}</span>}
                          {record.openFoodFacts?.sourceUrl && (
                            <a className="ad-ingredient-source" href={record.openFoodFacts.sourceUrl} target="_blank" rel="noreferrer">
                              Open Food Facts · {record.openFoodFacts.code || "Source"}
                            </a>
                          )}
                        </div>
                      ) : entity === "ingredients" && column.key === "group" ? (
                        <span className="ad-ingredient-group">{record.group || "Other"}</span>
                      ) : entity === "ingredients" && ["caloriesPer100g", "proteinPer100g", "carbohydratesPer100g", "fatsPer100g", "fiberPer100g"].includes(column.key) ? (
                        record[column.key] == null || record[column.key] === ""
                          ? <span className="ad-ingredient-nutrient ad-ingredient-nutrient--missing">Not set</span>
                          : <span className="ad-ingredient-nutrient"><b>{record[column.key]}</b><small>{column.key === "caloriesPer100g" ? "kcal" : "g"}</small></span>
                      ) : entity === "ingredients" && ["tags", "allergens"].includes(column.key) ? (
                        Array.isArray(record[column.key]) && record[column.key].length
                          ? <div className="ad-ingredient-relations">{record[column.key].map((name) => <span key={name} className={`ad-ingredient-relations__chip${column.key === "allergens" ? " ad-ingredient-relations__chip--allergen" : ""}`}>{name}</span>)}</div>
                          : <span className="ad-ingredient-relations__empty">None</span>
                      ) : column.key === "calories" ? (record.calories == null || record.calories === "" ? "—" : `${record.calories} kcal`)
                          : column.key === "proteinGrams" ? (record.proteinGrams == null || record.proteinGrams === "" ? "—" : `${record.proteinGrams} g`)
                            : column.key === "carbohydratesGrams" ? (record.carbohydratesGrams == null || record.carbohydratesGrams === "" ? "—" : `${record.carbohydratesGrams} g`)
                              : column.key === "fatsGrams" ? (record.fatsGrams == null || record.fatsGrams === "" ? "—" : `${record.fatsGrams} g`)
                            : column.key === "caloriesPer100g" ? (record.caloriesPer100g == null ? "—" : `${record.caloriesPer100g} kcal`)
                              : column.key === "proteinPer100g" ? (record.proteinPer100g == null ? "—" : `${record.proteinPer100g} g`)
                          : column.key === "category" && entity === "meals" ? mealCategoryLabel(record.category)
                          : Array.isArray(record[column.key]) ? (record[column.key].join(", ") || "—") : record[column.key] || "—"}
                    </td>
                  ))}
                </tr>
              ))}
              {!shown.length && <tr><td className="ad-empty" colSpan={config.columns.length}>No {config.title.toLowerCase()} match your search.</td></tr>}
            </tbody>
          </table>
        </div>
        <footer className="ad-tablefoot">
          <span>Showing {filtered.length ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, filtered.length)} of {filtered.length} {config.title.toLowerCase()}</span>
          <div className={`ad-pager${entity === "ingredients" ? " ad-pager--compact" : ""}`}>
            {entity === "ingredients" ? (
              <>
                <button type="button" aria-label="Go to first ingredients page" disabled={page === 1} onClick={() => setPage(1)}>First</button>
                <button type="button" aria-label="Go to previous ingredients page" disabled={page === 1} onClick={() => setPage((current) => current - 1)}>‹ Prev</button>
                <span className="ad-pager__status" aria-live="polite">Page <b>{page}</b> of {pageCount}</span>
                <button type="button" aria-label="Go to next ingredients page" disabled={page === pageCount} onClick={() => setPage((current) => current + 1)}>Next ›</button>
                <button type="button" aria-label="Go to last ingredients page" disabled={page === pageCount} onClick={() => setPage(pageCount)}>Last</button>
              </>
            ) : (
              <>
                <button type="button" disabled={page === 1} onClick={() => setPage((current) => current - 1)}>‹ Previous</button>
                {Array.from({ length: pageCount }, (_, index) => index + 1).map((number) => <button key={number} type="button" className={page === number ? "is-on" : ""} onClick={() => setPage(number)}>{number}</button>)}
                <button type="button" disabled={page === pageCount} onClick={() => setPage((current) => current + 1)}>Next ›</button>
              </>
            )}
          </div>
        </footer>
      </section>
      {editing !== undefined && <AdminEntityForm key={editing?.id || "new"} entity={entity} record={editing} data={{ ...lookupData, config }} onSave={save} onClose={() => setEditing(undefined)} onCreateReference={onCreateReference} />}
      <ConfirmDialog
        open={Boolean(removing)}
        danger
        busy={busy}
        title={`Delete ${config.singular.toLowerCase()}?`}
        message={removing ? `“${removing.name}” will be permanently removed from this list.` : ""}
        confirmLabel="Delete"
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </>
  );
}
