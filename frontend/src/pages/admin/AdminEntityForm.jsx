import { useEffect, useState } from "react";
import { CATEGORIES, uploadMealImage } from "../../services/mealsService";
import { normalizeMealCategory } from "../../data/mealCategories";
import { useToast } from "../../context/ToastContext";
import { useNotifications } from "../../context/NotificationContext";
import { calculateMealNutrition } from "../../../../shared/nutrition.mjs";
import { apiRequest } from "../../services/apiClient";

const EMPTY = { name: "", description: "", preparationInstructions: "", group: "", category: "", categoryId: "", image: "", emoji: "🍽️", ingredients: [], tags: [], allergens: [], calories: "", proteinGrams: "", carbohydratesGrams: "", fatsGrams: "", fiberGrams: "", caloriesPer100g: "", proteinPer100g: "", carbohydratesPer100g: "", fatsPer100g: "", fiberPer100g: "" };

const mergeOptions = (first, second) => [...new Map([...first, ...second].map((item) => [item.id || item.name, item])).values()];

function MultiSelect({ label, options, selected, onChange, onAddOption }) {
  const { showToast } = useToast();
  const { notify } = useNotifications();
  const [newValue, setNewValue] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");
  const [addedMessage, setAddedMessage] = useState("");

  const addOption = async () => {
    const name = newValue.trim();
    if (!name) {
      const message = `Enter a ${label.toLowerCase().replace(/s$/, "")} name.`;
      setAddError(message);
      showToast(message, "error");
      return;
    }

    const existing = options.find((option) => String(option.name || "").toLowerCase() === name.toLowerCase());
    if (existing) {
      if (!selected.includes(existing.name)) onChange([...selected, existing.name]);
      setNewValue("");
      setAddError("");
      setAddedMessage(`${existing.name} selected.`);
      return;
    }

    setAdding(true);
    setAddError("");
    setAddedMessage("");
    try {
      const option = await onAddOption(name);
      if (!selected.includes(option.name)) onChange([...selected, option.name]);
      setNewValue("");
      setAddedMessage(`${option.name} added and selected.`);
      notify({ audience: "admin", title: `${label.replace(/s$/, "")} added`, message: `“${option.name}” was added and selected.`, type: "success" });
    } catch (error) {
      const message = error.message || `Could not add this ${label.toLowerCase().replace(/s$/, "")}.`;
      setAddError(message);
      showToast(message, "error");
    } finally {
      setAdding(false);
    }
  };

  return (
    <fieldset className="ad-multiselect">
      <legend>{label}</legend>
      <div className="ad-multiselect__options">
        {options.map((option) => (
          <label key={option.id} className="ad-check">
            <input type="checkbox" checked={selected.includes(option.name)} onChange={() => onChange(selected.includes(option.name) ? selected.filter((item) => item !== option.name) : [...selected, option.name])} />
            {option.name}
          </label>
        ))}
        {!options.length && <span className="ad-empty-state">No {label.toLowerCase()} yet. Add one below.</span>}
      </div>
      <div className="ad-inline-option">
        <input aria-label={`New ${label.toLowerCase().replace(/s$/, "")}`} value={newValue} onChange={(event) => setNewValue(event.target.value)} onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            addOption();
          }
        }} placeholder={`New ${label.toLowerCase().replace(/s$/, "")} name`} />
        <button type="button" className="ad-text-action" disabled={adding} onClick={addOption}>{adding ? "Adding..." : `Add ${label.toLowerCase().replace(/s$/, "")}`}</button>
      </div>
      {addedMessage && <p className="ad-inline-success" role="status">{addedMessage}</p>}
      {addError && <p className="field__msg field__msg--error" role="alert">{addError}</p>}
    </fieldset>
  );
}

export default function AdminEntityForm({ entity, record, data, onSave, onClose, onCreateReference }) {
  const { showToast } = useToast();
  const [values, setValues] = useState(() => ({
    ...EMPTY,
    ...record,
    group: entity === "ingredients" ? record?.group || "Other" : record?.group || "",
    ingredients: record?.ingredients || [],
    tags: record?.tags || [],
    allergens: record?.allergens || [],
  }));
  const [newReferences, setNewReferences] = useState({ tags: [], allergens: [] });
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(record?.image || record?.imageUrl || "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [openFoodQuery, setOpenFoodQuery] = useState(record?.name || "");
  const [openFoodResults, setOpenFoodResults] = useState([]);
  const [openFoodLoading, setOpenFoodLoading] = useState(false);
  const [openFoodError, setOpenFoodError] = useState("");
  const config = data.config;
  const update = (key, value) => setValues((current) => ({ ...current, [key]: value }));
  const searchOpenFood = async () => {
    const query = openFoodQuery.trim();
    if (query.length < 2) {
      setOpenFoodError("Enter at least 2 characters.");
      return;
    }
    setOpenFoodLoading(true);
    setOpenFoodError("");
    try {
      const result = await apiRequest(`/admin/openfood/search?q=${encodeURIComponent(query)}`);
      setOpenFoodResults(Array.isArray(result.products) ? result.products : []);
      if (!result.products?.length) setOpenFoodError("No matching Open Food Facts products found.");
    } catch (searchError) {
      setOpenFoodError(searchError.message || "Could not search Open Food Facts.");
      setOpenFoodResults([]);
    } finally {
      setOpenFoodLoading(false);
    }
  };
  const cleanTag = (tag) => String(tag || "").replace(/^(en|fr):/, "").replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  const importOpenFoodProduct = (product) => {
    const nutrition = product.nutritionPer100g || {};
    const allergens = product.allergenTags.map((tag) => cleanTag(tag));
    const tags = [...product.labelTags, ...product.categoryTags]
      .slice(0, 12)
      .map(cleanTag);
    const matchedAllergens = (data.allergens || [])
      .filter((allergen) => allergens.some((name) => name.toLowerCase().includes(String(allergen.name).toLowerCase()) || String(allergen.name).toLowerCase().includes(name.toLowerCase())))
      .map((allergen) => allergen.name);
    setValues((current) => ({
      ...current,
      name: current.name || product.name,
      description: current.description || [
        product.brands ? `Brand: ${product.brands}` : "",
        product.quantity ? `Quantity: ${product.quantity}` : "",
        product.ingredientsText ? `Ingredients: ${product.ingredientsText}` : "",
      ].filter(Boolean).join("\n"),
      caloriesPer100g: nutrition.calories != null ? String(nutrition.calories) : current.caloriesPer100g,
      proteinPer100g: nutrition.protein != null ? String(nutrition.protein) : current.proteinPer100g,
      carbohydratesPer100g: nutrition.carbohydrates != null ? String(nutrition.carbohydrates) : current.carbohydratesPer100g,
      fatsPer100g: nutrition.fats != null ? String(nutrition.fats) : current.fatsPer100g,
      fiberPer100g: nutrition.fiber != null ? String(nutrition.fiber) : current.fiberPer100g,
      allergens: [...new Set([...(current.allergens || []), ...matchedAllergens])],
      tags: [...new Set([...(current.tags || []), ...tags.slice(0, 6)])],
      openFoodFacts: {
        code: product.code,
        name: product.name,
        brands: product.brands,
        quantity: product.quantity,
        servingSize: product.servingSize,
        imageUrl: product.imageUrl,
        ingredientsText: product.ingredientsText,
        allergenTags: product.allergenTags,
        labelTags: product.labelTags,
        categoryTags: product.categoryTags,
        ecoscore: product.ecoscore,
        novaGroup: product.novaGroup,
        source: product.source || "Open Food Facts",
        dataSource: product.dataSource || "",
        sourceUrl: product.source === "bundled calorie database"
          ? "https://github.com/chpalitom09-bot/Open-food-calories"
          : product.code ? `https://world.openfoodfacts.org/product/${product.code}` : "https://world.openfoodfacts.org/",
      },
    }));
    setOpenFoodResults([]);
  };
  const nutritionPreview = calculateMealNutrition(
    values.ingredients.map((item) => ({ ingredientId: item.id, quantityGrams: item.quantityGrams })),
    new Map(data.ingredients.map((ingredient) => [ingredient.id, ingredient])),
  );

  useEffect(() => () => {
    if (imagePreview.startsWith("blob:")) URL.revokeObjectURL(imagePreview);
  }, [imagePreview]);

  const submit = async (event) => {
    event.preventDefault();
    if (!values.name.trim()) {
      const message = `${config.singular} name is required.`;
      setError(message);
      showToast(message, "error");
      return;
    }
    if (entity === "meals" && !values.category) {
      const message = "Choose a category for this meal.";
      setError(message);
      showToast(message, "error");
      return;
    }
    if (entity === "meals") {
      const invalidIngredient = values.ingredients.find((item) => !item.id || !Number.isFinite(Number(item.quantityGrams))
        || Number(item.quantityGrams) <= 0 || Number(item.quantityGrams) > 1000000);
      if (invalidIngredient) {
        const message = "Choose an ingredient and enter its quantity in grams (greater than 0 and no more than 1,000,000).";
        setError(message);
        showToast(message, "error");
        return;
      }
    }
    if (entity === "ingredients" && !values.group.trim()) {
      const message = "Ingredient group is required.";
      setError(message);
      showToast(message, "error");
      return;
    }
    setError("");
    setBusy(true);
    try {
      let image = values.image || values.imageUrl || "";
      if (entity === "meals" && imageFile) image = await uploadMealImage(imageFile, data.adminUid);
      const ingredients = values.ingredients.map((item) => {
        const reference = data.ingredients.find((ingredient) => ingredient.id === item.id);
        return {
          ...item,
          name: reference?.name || item.name || "",
          isReference: reference?.isReference ?? item.isReference,
          allergenIds: [...new Set([...(Array.isArray(item.allergenIds) ? item.allergenIds : []), ...(reference?.allergenIds || [])])],
          quantityGrams: Number(item.quantityGrams),
        };
      });
      const selectedCategory = data.categoryReferences.find((category) => (
        (category.mealCategoryKey || category.name) === values.category
      ));
      const categoryId = selectedCategory?.id || "";
      const tagIds = values.tags
        .map((name) => [...data.tags, ...newReferences.tags].find((tag) => tag.name === name))
        .filter((tag) => tag?.isReference)
        .map((tag) => tag.id);
      const allergenIds = values.allergens
        .map((name) => [...data.allergens, ...newReferences.allergens].find((allergen) => allergen.name === name))
        .filter((allergen) => allergen?.isReference)
        .map((allergen) => allergen.id);
      const mealAllergenIds = [...new Set([
        ...allergenIds,
        ...values.ingredients.flatMap((ingredient) => Array.isArray(ingredient.allergenIds) ? ingredient.allergenIds : []),
      ])];
      const totals = calculateMealNutrition(
        ingredients.map((item) => ({ ingredientId: item.id, quantityGrams: item.quantityGrams })),
        new Map(data.ingredients.map((ingredient) => [ingredient.id, ingredient])),
      );
      await onSave({
        ...values,
        ...totals,
        ingredients,
        ...(entity === "meals" ? { categoryId } : {}),
        tagIds,
        allergenIds: entity === "meals" ? mealAllergenIds : allergenIds,
        image,
        name: values.name.trim(),
      });
      onClose();
    } catch (saveError) {
      const message = saveError.code === "permission-denied"
        ? "Firestore denied this change. Publish the current firestore.rules and confirm this verified account has administrator access."
        : saveError.message || `Could not save this ${config.singular.toLowerCase()}.`;
      setError(message);
      showToast(message, "error");
    } finally {
      setBusy(false);
    }
  };

  const addIngredient = () => update("ingredients", [...values.ingredients, { id: "", allergenIds: [], quantityGrams: "" }]);
  const patchIngredient = (index, patch) => update("ingredients", values.ingredients.map((item, i) => i === index ? { ...item, ...patch } : item));
  const removeMealImage = () => {
    setImageFile(null);
    setImagePreview("");
    setValues((current) => ({ ...current, image: "", imageUrl: "" }));
  };
  const addReference = async (target, name) => {
    const option = await onCreateReference(target, name);
    const reference = { ...option, isReference: option.isReference !== false };
    setNewReferences((current) => ({ ...current, [target]: [...current[target], reference] }));
    return reference;
  };

  return (
    <div className="modal" onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}>
      <form className="modal__panel ad-entity-form" role="dialog" aria-modal="true" aria-labelledby="entity-form-title" onSubmit={submit}>
        <h2 id="entity-form-title">{record ? `Edit ${config.singular}` : `Add ${config.singular}`}</h2>
        {entity === "meals" && <p className="ad-local-note">Edit the meal details below. Ingredient quantities and nutrition totals are calculated in grams from the ingredient library.</p>}
        <div className="ad-entity-grid">
          <label className="ad-label ad-entity-span">Name
            <input autoFocus value={values.name} onChange={(event) => update("name", event.target.value)} />
          </label>
          {entity === "meals" ? (
            <>
              <label className="ad-label">Category
                <select value={values.category} onChange={(event) => {
                  const category = data.categories.find((item) => (
                    (item.mealCategoryKey || item.name) === event.target.value
                  ));
                  const categoryValue = category?.mealCategoryKey || event.target.value;
                  setValues((current) => ({
                    ...current,
                    category: CATEGORIES.includes(normalizeMealCategory(categoryValue))
                      ? normalizeMealCategory(categoryValue)
                      : categoryValue,
                    categoryId: category?.isReference ? category.id : "",
                  }));
                }}>
                  <option value="">Choose category</option>
                  {data.categories.map((category) => (
                    <option key={category.id} value={category.mealCategoryKey || category.name}>{category.name}</option>
                  ))}
                </select>
              </label>
              <label className="ad-label ad-entity-span">Description
                <textarea rows="3" value={values.description} onChange={(event) => update("description", event.target.value)} />
              </label>
              <label className="ad-label ad-entity-span">Preparation instructions
                <textarea rows="4" maxLength="3000" value={values.preparationInstructions || ""} onChange={(event) => update("preparationInstructions", event.target.value)} />
              </label>
              <label className="ad-label ad-entity-span">Meal image
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
                    setError("Select a JPG, PNG, or WEBP image.");
                    return;
                  }
                  if (file.size > 5 * 1024 * 1024) {
                    setError("Image must be smaller than 5 MB.");
                    return;
                  }
                  setError("");
                  setImageFile(file);
                  setImagePreview(URL.createObjectURL(file));
                  event.target.value = "";
                }} />
              </label>
              <div className="ad-image-preview ad-entity-span" aria-label="Meal image preview">
                {imagePreview ? <img src={imagePreview} alt="Meal preview" /> : <span>No image selected</span>}
                <span>Image preview</span>
                {imagePreview && <button type="button" className="ad-text-action" onClick={removeMealImage}>Remove image</button>}
              </div>
              <fieldset className="ad-multiselect ad-entity-span">
                <legend>Ingredients</legend>
                {values.ingredients.map((item, index) => (
                  <div className="ad-ingredient-row" key={`${index}-${item.id}`}>
                    <select aria-label={`Ingredient ${index + 1}`} value={item.id} onChange={(event) => {
                      const ingredient = data.ingredients.find((itemOption) => itemOption.id === event.target.value);
                      patchIngredient(index, { id: event.target.value, name: ingredient?.name || "", isReference: ingredient?.isReference ?? false, allergenIds: ingredient?.allergenIds || [] });
                    }}>
                      <option value="">Choose ingredient</option>
                      {data.ingredients.map((ingredient) => <option key={ingredient.id} value={ingredient.id}>{ingredient.name}</option>)}
                    </select>
                    <input
                      type="number"
                      min="0.1"
                      max="1000000"
                      step="any"
                      inputMode="decimal"
                      aria-label={`Quantity in grams for ingredient ${index + 1}`}
                      placeholder="Quantity (g)"
                      value={item.quantityGrams ?? ""}
                      onChange={(event) => patchIngredient(index, { quantityGrams: event.target.value })}
                    />
                    <button className="ad-text-action" type="button" onClick={() => update("ingredients", values.ingredients.filter((_, i) => i !== index))}>Remove</button>
                    {data.allergens.length > 0 && <div className="ad-ingredient-allergens">
                      <span>Ingredient allergens</span>
                      {data.allergens.map((allergen) => <label key={allergen.id} className="ad-check ad-check--allergen">
                        <input type="checkbox" checked={(item.allergenIds || []).includes(allergen.id)} onChange={() => patchIngredient(index, { allergenIds: (item.allergenIds || []).includes(allergen.id) ? item.allergenIds.filter((id) => id !== allergen.id) : [...(item.allergenIds || []), allergen.id] })} />
                        {allergen.name}
                      </label>)}
                    </div>}
                  </div>
                ))}
                <button className="ad-text-action" type="button" onClick={addIngredient}>+ Add ingredient</button>
              </fieldset>
              <MultiSelect label="Tags" options={mergeOptions(data.tags, newReferences.tags)} selected={values.tags} onChange={(selected) => update("tags", selected)} onAddOption={(name) => addReference("tags", name)} />
              <MultiSelect label="Allergens" options={mergeOptions(data.allergens, newReferences.allergens)} selected={values.allergens} onChange={(selected) => update("allergens", selected)} onAddOption={(name) => addReference("allergens", name)} />
            </>
          ) : (
            <>
              {entity === "ingredients" ? (
                <>
                  <fieldset className="ad-openfood ad-entity-span">
                    <legend>Open Food Facts</legend>
                    <p>Search the public product database and import nutrition and ingredient details.</p>
                    <div className="ad-openfood__search">
                      <input
                        value={openFoodQuery}
                        onChange={(event) => setOpenFoodQuery(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            searchOpenFood();
                          }
                        }}
                        placeholder="Search an ingredient or product"
                        aria-label="Search Open Food Facts"
                      />
                      <button type="button" className="btn btn--secondary" disabled={openFoodLoading} onClick={searchOpenFood}>
                        {openFoodLoading ? "Searching..." : "Search"}
                      </button>
                    </div>
                    {openFoodError && <p className="field__msg field__msg--error" role="alert">{openFoodError}</p>}
                    {openFoodResults.length > 0 && (
                      <div className="ad-openfood__results">
                        {openFoodResults.map((product) => (
                          <button type="button" key={product.code || product.name} className="ad-openfood__result" onClick={() => importOpenFoodProduct(product)}>
                            {product.imageUrl ? <img src={product.imageUrl} alt="" /> : <span className="ad-openfood__placeholder" aria-hidden="true">OFF</span>}
                            <span>
                              <strong>{product.name}</strong>
                              <small>{[product.brands, product.quantity, product.servingSize].filter(Boolean).join(" · ")}</small>
                              {product.ingredientsText && <small>{product.ingredientsText}</small>}
                              <span className="ad-openfood__nutrition">
                                <b>{product.nutritionPer100g?.calories != null ? `${product.nutritionPer100g.calories} kcal` : "Kcal unavailable"}</b>
                                <span>{product.nutritionPer100g?.protein != null ? `${product.nutritionPer100g.protein} g protein` : "Protein unavailable"}</span>
                                <span>{product.nutritionPer100g?.carbohydrates != null ? `${product.nutritionPer100g.carbohydrates} g glucides` : "Glucides unavailable"}</span>
                                <span>{product.nutritionPer100g?.fats != null ? `${product.nutritionPer100g.fats} g lipides` : "Lipides unavailable"}</span>
                                <span>{product.nutritionPer100g?.fiber != null ? `${product.nutritionPer100g.fiber} g fibre` : "Fibre unavailable"}</span>
                              </span>
                            </span>
                            <b>Import</b>
                          </button>
                        ))}
                      </div>
                    )}
                  </fieldset>
                  <label className="ad-label">Group
                    <input list="ingredient-groups" maxLength={60} value={values.group} onChange={(event) => update("group", event.target.value)} placeholder="e.g. Vegetables" />
                    <datalist id="ingredient-groups">
                      {[...new Set(data.ingredients.map((ingredient) => String(ingredient.group || "").trim()).filter(Boolean))]
                        .map((group) => <option key={group} value={group} />)}
                    </datalist>
                  </label>
                  <fieldset className="ad-ingredient-nutrition">
                    <legend>Nutrition per 100 g</legend>
                    <p>These values are used to calculate nutrition totals for meals.</p>
                    <div className="ad-ingredient-nutrition__fields">
                      <label className="ad-label">Calories
                        <span className="ad-ingredient-nutrition__input">
                          <input type="number" min="0" max="1000" step="any" inputMode="decimal" value={values.caloriesPer100g ?? ""} onChange={(event) => update("caloriesPer100g", event.target.value)} />
                          <span>kcal</span>
                        </span>
                      </label>
                      <label className="ad-label">Protein
                        <span className="ad-ingredient-nutrition__input">
                          <input type="number" min="0" max="100" step="any" inputMode="decimal" value={values.proteinPer100g ?? ""} onChange={(event) => update("proteinPer100g", event.target.value)} />
                          <span>g</span>
                        </span>
                      </label>
                      <label className="ad-label">Glucides (carbohydrates)
                        <span className="ad-ingredient-nutrition__input">
                          <input type="number" min="0" max="100" step="any" inputMode="decimal" value={values.carbohydratesPer100g ?? ""} onChange={(event) => update("carbohydratesPer100g", event.target.value)} />
                          <span>g</span>
                        </span>
                      </label>
                      <label className="ad-label">Lipides (fat)
                        <span className="ad-ingredient-nutrition__input">
                          <input type="number" min="0" max="100" step="any" inputMode="decimal" value={values.fatsPer100g ?? ""} onChange={(event) => update("fatsPer100g", event.target.value)} />
                          <span>g</span>
                        </span>
                      </label>
                      <label className="ad-label">Fibre
                        <span className="ad-ingredient-nutrition__input">
                          <input type="number" min="0" max="100" step="any" inputMode="decimal" value={values.fiberPer100g ?? ""} onChange={(event) => update("fiberPer100g", event.target.value)} />
                          <span>g</span>
                        </span>
                      </label>
                    </div>
                  </fieldset>
                  <MultiSelect label="Tags" options={mergeOptions(data.tags, newReferences.tags)} selected={values.tags} onChange={(selected) => update("tags", selected)} onAddOption={(name) => addReference("tags", name)} />
                  <MultiSelect label="Ingredient allergens" options={mergeOptions(data.allergens, newReferences.allergens)} selected={values.allergens} onChange={(selected) => update("allergens", selected)} onAddOption={(name) => addReference("allergens", name)} />
                  <label className="ad-label ad-entity-span">Description
                    <textarea rows="3" maxLength={500} value={values.description} onChange={(event) => update("description", event.target.value)} />
                  </label>
                </>
              ) : (
                <>
                  <label className="ad-label">Group<input value={values.group} onChange={(event) => update("group", event.target.value)} placeholder={entity === "categories" ? "Meals" : "e.g. Diet"} /></label>
                  <label className="ad-label ad-entity-span">Description
                    <textarea rows="3" value={values.description} onChange={(event) => update("description", event.target.value)} />
                  </label>
                </>
              )}
            </>
          )}
        </div>
        {entity === "meals" && <p className="ad-local-note" aria-live="polite">
          Estimated total: {nutritionPreview.calories == null ? "calories unavailable" : `${nutritionPreview.calories} kcal`}
          {nutritionPreview.proteinGrams == null ? " · protein unavailable" : ` · ${nutritionPreview.proteinGrams} g protein`}
          {nutritionPreview.carbohydratesGrams == null ? " · carbohydrates unavailable" : ` · ${nutritionPreview.carbohydratesGrams} g glucides`}
          {nutritionPreview.fatsGrams == null ? " · fat unavailable" : ` · ${nutritionPreview.fatsGrams} g lipides`}
          {nutritionPreview.fiberGrams == null ? " · fibre unavailable" : ` · ${nutritionPreview.fiberGrams} g fibre`}
        </p>}
        <p className="ad-local-note">{entity === "ingredients"
          ? "Enter optional nutrition values per 100 g. Users enter the amount in grams when adding ingredients to a meal."
          : "Changes are saved to the database. New tags and allergens are added to their library immediately; selected items are attached when you save the meal."}</p>
        {error && <p className="field__msg field__msg--error" role="alert">{error}</p>}
        <div className="modal__actions">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="btn btn--primary" disabled={busy}>{busy ? "Saving..." : record ? "Save changes" : `Add ${config.singular.toLowerCase()}`}</button>
        </div>
      </form>
    </div>
  );
}
