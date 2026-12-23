import { useEffect, useMemo, useState } from "react";
import Button from "../components/ui/Button";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import MealImage from "../components/ui/MealImage";
import Icon from "../components/ui/Icon";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationContext";
import { useToast } from "../context/ToastContext";
import { listMealReferences } from "../services/referenceService";
import { addMeal, addReview, CATEGORIES, deleteMeal, deleteMealImageByUrl, subscribeMeals, subscribeReviews, updateMeal, updateReview, uploadMealImage } from "../services/mealsService";
import useGroupScope from "../hooks/useGroupScope";
import { mealCategoryLabel, normalizeMealCategory } from "../data/mealCategories";
import { calculateMealNutrition } from "../../../shared/nutrition.mjs";

const EMPTY_FORM = {
  name: "",
  category: "",
  description: "",
  ingredients: [{ ingredientGroup: "", ingredientId: "", name: "", allergenIds: [], quantityGrams: "", quantityUnit: "g", caloriesPer100g: null, proteinPer100g: null, carbohydratesPer100g: null, fatsPer100g: null, fiberPer100g: null }],
  tagIds: [],
  preparationInstructions: "",
  imageUrl: "",
  previewUrl: "",
  newFile: null,
  clearImage: false,
};

const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
const CUSTOM_INGREDIENT_GROUP = "__custom__";
const emptyIngredient = () => ({ ingredientGroup: "", ingredientId: "", name: "", allergenIds: [], quantityGrams: "", quantityUnit: "g", caloriesPer100g: null, proteinPer100g: null, carbohydratesPer100g: null, fatsPer100g: null, fiberPer100g: null });

// Older meals store ingredients as plain strings; newer ones also keep ingredientDetails with allergens.
function ingredientsForForm(meal, libraryIngredients) {
  const byId = new Map(libraryIngredients.map((item) => [item.id, item]));
  const byName = new Map(libraryIngredients.map((item) => [item.name.trim().toLowerCase(), item]));
  const formItem = (item) => {
    const storedId = item?.ingredientId || item?.id || "";
    const reference = byId.get(storedId) || byName.get(String(item?.name || "").trim().toLowerCase());
    if (reference) {
      return {
        ...emptyIngredient(),
        ingredientGroup: reference.group || "Other",
        ingredientId: reference.id,
        name: reference.name,
        allergenIds: Array.isArray(item?.allergenIds) ? item.allergenIds : Array.isArray(reference.allergenIds) ? reference.allergenIds : [],
        quantityGrams: item?.quantityGrams == null ? "" : String(item.quantityGrams),
        quantityUnit: reference.type === "unit" && reference.weightPerUnit ? "unit" : "g",
        caloriesPer100g: reference.caloriesPer100g ?? null,
        proteinPer100g: reference.proteinPer100g ?? null,
        carbohydratesPer100g: reference.carbohydratesPer100g ?? null,
        fatsPer100g: reference.fatsPer100g ?? null,
        fiberPer100g: reference.fiberPer100g ?? null,
      };
    }
    return {
      ...emptyIngredient(),
      ingredientGroup: item?.name ? CUSTOM_INGREDIENT_GROUP : "",
      name: item?.name || "",
      allergenIds: Array.isArray(item?.allergenIds) ? item.allergenIds : [],
      quantityGrams: item?.quantityGrams == null ? "" : String(item.quantityGrams),
    };
  };
  if (Array.isArray(meal.ingredientDetails) && meal.ingredientDetails.length) {
    return meal.ingredientDetails.map(formItem);
  }
  const names = Array.isArray(meal.ingredients) ? meal.ingredients : [];
  return names.length
    ? names.map((item) => formItem(typeof item === "string" ? { name: item } : item))
    : [emptyIngredient()];
}

export default function MyMeals() {
  const { user } = useAuth();
  const { group, loading: groupLoading, error: groupError } = useGroupScope();
  const { notify } = useNotifications();
  const { showToast } = useToast();
  const [meals, setMeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editorOpen, setEditorOpen] = useState(false);
  const [mealToDelete, setMealToDelete] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingMeal, setEditingMeal] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [formError, setFormError] = useState("");
  const [pageError, setPageError] = useState("");
  const [references, setReferences] = useState({ tags: [], allergens: [], ingredients: [] });
  const [referencesError, setReferencesError] = useState("");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");
  const [reviews, setReviews] = useState([]);
  const [reviewsError, setReviewsError] = useState("");
  const [reviewDrafts, setReviewDrafts] = useState({});
  const [reviewSaving, setReviewSaving] = useState({});
  const [reviewFeedback, setReviewFeedback] = useState({});
  const [ingredientSearch, setIngredientSearch] = useState({});
  const [ingredientGroupFilter, setIngredientGroupFilter] = useState({});
  const [ingredientListOpen, setIngredientListOpen] = useState({});

  useEffect(() => {
    let active = true;
    if (!user) return undefined;
    listMealReferences()
      .then((result) => { if (active) { setReferences(result); setReferencesError(""); } })
      .catch(() => { if (active) setReferencesError("Could not load the ingredient library, tags, or allergens. Check your connection and reopen this page."); });
    return () => { active = false; };
  }, [user?.uid]);

  const tagName = (id) => references.tags.find((item) => item.id === id)?.name;
  const allergenName = (id) => references.allergens.find((item) => item.id === id)?.name;
  const mealAllergenIds = (meal) => [...new Set([
    ...(Array.isArray(meal.allergenIds) ? meal.allergenIds : []),
    ...(Array.isArray(meal.ingredientDetails) ? meal.ingredientDetails.flatMap((item) => Array.isArray(item?.allergenIds) ? item.allergenIds : []) : []),
  ])];
  const ingredientGroups = [...new Set(references.ingredients.map((item) => String(item.group || "").trim() || "Other"))]
    .sort((a, b) => a.localeCompare(b));
  const searchIngredientLibrary = (index) => {
    const term = String(ingredientSearch[index] ?? "").trim().toLowerCase();
    const group = ingredientGroupFilter[index] || "";
    return references.ingredients
      .filter((item) => !group || group === "All" || String(item.group || "Other") === group)
      .filter((item) => {
        if (!term) return true;
        const haystack = `${item.name || ""} ${item.frenchName || ""} ${item.englishName || ""}`.toLowerCase();
        return haystack.includes(term);
      })
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")))
      .slice(0, 8);
  };
  const nutritionPreview = calculateMealNutrition(
    form.ingredients.filter((ingredient) => ingredient.name.trim()),
    new Map(references.ingredients.map((ingredient) => [ingredient.id, ingredient])),
  );

  useEffect(() => {
    if (!editorOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !saving) closeEditor();
    };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [editorOpen, saving]);

  useEffect(() => {
    if (!user) {
      setMeals([]);
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    const unsubscribe = subscribeMeals(
      user.uid,
      (nextMeals) => {
        setMeals(nextMeals);
        setLoading(false);
        setPageError("");
      },
      (error) => {
        console.error("Failed to load meals:", error);
        setLoading(false);
        setPageError(error.code === "permission-denied"
          ? "Firestore denied access. Verify your email and publish the current firestore.rules to your Firebase project."
          : error.message || "Could not load your meals.");
      },
      group?.id || null,
    );

    return () => unsubscribe();
  }, [user?.uid, group?.id]);

  useEffect(() => {
    if (!user) {
      setReviews([]);
      return undefined;
    }
    return subscribeReviews(
      user.uid,
      (nextReviews) => {
        setReviews(nextReviews);
        setReviewsError("");
      },
      (error) => {
        console.error("Failed to load reviews:", error);
        setReviewsError(error.message || "Could not load your meal ratings.");
      },
    );
  }, [user?.uid]);

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setFormError("");
    setUploadProgress(0);
  };

  const openCreate = () => {
    setEditingMeal(null);
    resetForm();
    setEditorOpen(true);
  };

  const openEdit = (meal) => {
    setEditingMeal(meal);
    setForm({
      name: meal.name || "",
      category: normalizeMealCategory(meal.category) || "starter",
      description: meal.description || "",
      ingredients: ingredientsForForm(meal, references.ingredients),
      tagIds: Array.isArray(meal.tagIds) ? meal.tagIds : [],
      preparationInstructions: meal.preparationInstructions || "",
      imageUrl: meal.imageUrl || "",
      previewUrl: meal.imageUrl || "",
      newFile: null,
      clearImage: false,
    });
    setFormError("");
    setUploadProgress(0);
    setEditorOpen(true);
  };

  const handleFieldChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const handleImageChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!allowedTypes.includes(file.type)) {
      setFormError("Please upload a JPG, PNG, or WEBP image.");
      event.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setFormError("Image must be smaller than 5 MB.");
      event.target.value = "";
      return;
    }

    setFormError("");
    if (form.previewUrl.startsWith("blob:")) URL.revokeObjectURL(form.previewUrl);
    setForm((current) => ({
      ...current,
      newFile: file,
      previewUrl: URL.createObjectURL(file),
      clearImage: false,
    }));
    event.target.value = "";
  };

  const removeCurrentImage = () => {
    if (form.previewUrl.startsWith("blob:")) URL.revokeObjectURL(form.previewUrl);
    setForm((current) => ({
      ...current,
      imageUrl: "",
      previewUrl: "",
      newFile: null,
      clearImage: true,
    }));
    setFormError("");
  };

  const closeEditor = () => {
    if (form.previewUrl.startsWith("blob:")) URL.revokeObjectURL(form.previewUrl);
    setEditorOpen(false);
    setEditingMeal(null);
    resetForm();
  };

  const patchIngredient = (index, patch) => {
    setForm((current) => ({
      ...current,
      ingredients: current.ingredients.map((ingredient, ingredientIndex) => ingredientIndex === index ? { ...ingredient, ...patch } : ingredient),
    }));
  };

  const toggleIngredientAllergen = (index, allergenId) => {
    setForm((current) => ({
      ...current,
      ingredients: current.ingredients.map((ingredient, ingredientIndex) => {
        if (ingredientIndex !== index) return ingredient;
        const has = ingredient.allergenIds.includes(allergenId);
        return { ...ingredient, allergenIds: has ? ingredient.allergenIds.filter((id) => id !== allergenId) : [...ingredient.allergenIds, allergenId] };
      }),
    }));
  };

  const setIngredientGroup = (index, group) => {
    patchIngredient(index, { ingredientGroup: group, ingredientId: "", name: "" });
  };

  const toggleTag = (tagId) => {
    setForm((current) => ({
      ...current,
      tagIds: current.tagIds.includes(tagId) ? current.tagIds.filter((id) => id !== tagId) : [...current.tagIds, tagId],
    }));
  };

  const addIngredient = () => {
    setForm((current) => ({ ...current, ingredients: [...current.ingredients, emptyIngredient()] }));
  };

  const removeIngredient = (index) => {
    setForm((current) => ({
      ...current,
      ingredients: current.ingredients.length === 1
        ? [emptyIngredient()]
        : current.ingredients.filter((_, ingredientIndex) => ingredientIndex !== index),
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!user) return;

    const name = form.name.trim();
    const description = form.description.trim();
    const ingredientDetails = [];
    for (const ingredient of form.ingredients) {
      const ingredientName = ingredient.name.trim();
      if (!ingredientName) continue;
      const reference = references.ingredients.find((item) => item.id === ingredient.ingredientId)
        || references.ingredients.find((item) => item.name.trim().toLowerCase() === ingredientName.toLowerCase());
      const ingredientAllergenIds = [...new Set([
        ...ingredient.allergenIds,
        ...(reference && Array.isArray(reference.allergenIds) ? reference.allergenIds : []),
      ])];
      ingredientDetails.push({
        ...(reference && !reference.bundled ? { ingredientId: reference.id } : {}),
        name: reference?.name || ingredientName,
        allergenIds: ingredientAllergenIds,
        quantityGrams: Number(ingredient.quantityGrams),
        quantityUnit: ingredient.quantityUnit || "g",
        ...(reference?.bundled ? {
          caloriesPer100g: reference.caloriesPer100g,
          proteinPer100g: reference.proteinPer100g,
          carbohydratesPer100g: reference.carbohydratesPer100g,
          fatsPer100g: reference.fatsPer100g,
          fiberPer100g: reference.fiberPer100g,
        } : {}),
      });
    }
    const allergenIds = [...new Set(ingredientDetails.flatMap((ingredient) => ingredient.allergenIds))];

    if (!name) {
      const message = "Add a meal name before saving.";
      setFormError(message);
      showToast(message, "error");
      return;
    }

    if (!form.category) {
      const message = "Select a category.";
      setFormError(message);
      showToast(message, "error");
      return;
    }
    for (const ingredient of ingredientDetails) {
      if (!Number.isFinite(ingredient.quantityGrams) || ingredient.quantityGrams <= 0 || ingredient.quantityGrams > 1000000) {
        const message = `Enter a quantity in grams greater than 0 and no more than 1,000,000 for ${ingredient.name}.`;
        setFormError(message);
        showToast(message, "error");
        return;
      }
    }

    setSaving(true);
    setFormError("");
    let uploadedImageUrl = "";

    try {
      let finalImageUrl = editingMeal?.imageUrl || form.imageUrl || "";
      const oldImageUrl = editingMeal?.imageUrl || "";

      if (form.clearImage) {
        finalImageUrl = "";
      } else if (form.newFile) {
        uploadedImageUrl = await uploadMealImage(form.newFile, user.uid, setUploadProgress);
        finalImageUrl = uploadedImageUrl;
      }

      const payload = {
        name,
        category: form.category,
        description,
        ...calculateMealNutrition(ingredientDetails, new Map(references.ingredients.map((ingredient) => [ingredient.id, ingredient]))),
        ingredientDetails,
        allergenIds,
        tagIds: form.tagIds,
        preparationInstructions: form.preparationInstructions.trim(),
        imageUrl: finalImageUrl,
      };

      if (editingMeal) {
        await updateMeal(editingMeal.id, payload, group?.id || null);
      } else {
        await addMeal(user.uid, payload, group?.id || null);
      }
      notify({ title: editingMeal ? "Meal modified" : "Meal added", message: `“${payload.name}” ${editingMeal ? "was updated" : "was added to your meals"}.`, type: "success" });

      if (oldImageUrl && oldImageUrl !== finalImageUrl) await deleteMealImageByUrl(oldImageUrl);
      closeEditor();
    } catch (error) {
      if (uploadedImageUrl) await deleteMealImageByUrl(uploadedImageUrl);
      const message = error.code === "permission-denied"
        ? "Firestore denied this save. Verify your email and publish the current firestore.rules to your Firebase project."
        : error.message || "Something went wrong while saving the meal.";
      setFormError(message);
      showToast(message, "error");
    } finally {
      setSaving(false);
      setUploadProgress(0);
    }
  };

  const visibleMeals = useMemo(() => {
    const term = search.trim().toLowerCase();
    return meals.filter((meal) => (
      (!term || String(meal.name || "").toLowerCase().includes(term))
      && (!categoryFilter || normalizeMealCategory(meal.category) === categoryFilter)
      && (!tagFilter || (Array.isArray(meal.tagIds) && meal.tagIds.includes(tagFilter)))
    ));
  }, [meals, search, categoryFilter, tagFilter]);
  const nutritionByMeal = useMemo(() => {
    const ingredientById = new Map(references.ingredients.map((ingredient) => [ingredient.id, ingredient]));
    return new Map(meals.map((meal) => {
      const details = Array.isArray(meal.ingredientDetails) ? meal.ingredientDetails : [];
      const hasQuantities = details.some((ingredient) => ingredient.quantityGrams != null);
      const nutrition = hasQuantities
        ? calculateMealNutrition(details, ingredientById)
        : {
          calories: meal.calories ?? null,
          proteinGrams: meal.proteinGrams ?? null,
          carbohydratesGrams: meal.carbohydratesGrams ?? null,
          fatsGrams: meal.fatsGrams ?? null,
          fiberGrams: meal.fiberGrams ?? null,
        };
      return [meal.id, nutrition];
    }));
  }, [meals, references.ingredients]);

  const reviewsByMeal = useMemo(() => {
    const latestReviews = new Map();
    const timestamp = (value) => {
      if (value && typeof value.toMillis === "function") return value.toMillis();
      if (value && typeof value.toDate === "function") return value.toDate().getTime();
      return Date.parse(value || "") || 0;
    };
    reviews.forEach((review) => {
      const current = latestReviews.get(review.mealId);
      if (!current || timestamp(review.updatedAt || review.createdAt) >= timestamp(current.updatedAt || current.createdAt)) {
        latestReviews.set(review.mealId, review);
      }
    });
    return latestReviews;
  }, [reviews]);

  const saveReview = async (event, meal) => {
    event.preventDefault();
    const draft = reviewDrafts[meal.id] || {};
    const existing = reviewsByMeal.get(meal.id);
    if (!Number.isInteger(draft.rating ?? existing?.rating) || (draft.rating ?? existing?.rating) < 1 || (draft.rating ?? existing?.rating) > 5) {
      setReviewFeedback((current) => ({ ...current, [meal.id]: "Choose a star rating before saving." }));
      return;
    }

    setReviewSaving((current) => ({ ...current, [meal.id]: true }));
    setReviewFeedback((current) => ({ ...current, [meal.id]: "" }));
    try {
      const reviewData = {
        mealId: meal.id,
        rating: draft.rating ?? existing.rating,
        comment: String(draft.comment ?? existing?.comment ?? "").trim(),
      };
      if (existing) {
        await updateReview(existing.id, reviewData, meal.name);
      } else {
        await addReview(user.uid, reviewData, meal.name);
      }
      setReviewDrafts((current) => {
        const next = { ...current };
        delete next[meal.id];
        return next;
      });
      setReviewFeedback((current) => ({ ...current, [meal.id]: "Your rating and comment were saved." }));
      showToast("Your rating and comment were saved.", "success");
    } catch (error) {
      const message = error.message || "Could not save your rating. Please try again.";
      setReviewFeedback((current) => ({
        ...current,
        [meal.id]: message,
      }));
      showToast(message, "error");
    } finally {
      setReviewSaving((current) => ({ ...current, [meal.id]: false }));
    }
  };

  const handleDelete = async () => {
    if (!mealToDelete) return;

    setDeleting(true);
    try {
      await deleteMeal(mealToDelete);
      notify({ title: "Meal deleted", message: `“${mealToDelete.name}” was removed from your meals.`, type: "warning" });
      setMealToDelete(null);
    } catch (error) {
      const message = error.message || "Unable to delete this meal.";
      setPageError(message);
      showToast(message, "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <main className="meals">
      <div className="meals__decor" aria-hidden="true">
        <svg className="meals__chef" viewBox="0 0 100 100">
          <path d="M26 56c-8-2-13-8-13-16 0-9 7-16 16-16 3-11 13-18 25-18 13 0 24 9 26 22 9 1 16 8 16 17 0 8-5 14-13 16v26H27V58" />
          <path d="M28 66c14 6 31 6 48 0M36 82v8h33v-8" />
        </svg>
        <svg className="meals__cutlery" viewBox="0 0 100 100">
          <path d="M23 13v24M14 13v15c0 8 4 13 10 13s10-5 10-13V13M24 41v47M69 13c-11 12-15 28-14 43h14V13ZM69 56v32" />
        </svg>
        <svg className="meals__leaf meals__leaf--one" viewBox="0 0 48 48">
          <path d="M6 39C8 18 22 7 42 5 40 25 29 39 6 39Z" />
          <path d="M8 40 33 15M18 30l-1-10M26 22l10 1" />
        </svg>
        <svg className="meals__leaf meals__leaf--two" viewBox="0 0 48 48">
          <path d="M6 39C8 18 22 7 42 5 40 25 29 39 6 39Z" />
          <path d="M8 40 33 15M18 30l-1-10M26 22l10 1" />
        </svg>
        <svg className="meals__leaf meals__leaf--three" viewBox="0 0 48 48">
          <path d="M6 39C8 18 22 7 42 5 40 25 29 39 6 39Z" />
          <path d="M8 40 33 15M18 30l-1-10M26 22l10 1" />
        </svg>
        <svg className="meals__wave" viewBox="0 0 1440 150" preserveAspectRatio="none">
          <path d="M0 61c98-28 139-22 205 18 72 43 112 31 205 24 105-8 128 39 245 31 111-8 153-40 263-23 95 14 133 20 234-2 105-23 176-70 288-45v86H0Z" />
          <path d="M0 101c112-37 153-15 245 11 109 31 179 9 286 2 137-9 206 54 338 21 117-30 170-2 293 7 122 9 186-51 278-37v45H0Z" />
        </svg>
      </div>
      <div className="meals__content">
        <header className="meals__head">
          <div>
            <h1>My Meals</h1>
            <p className="meals__intro">{group ? `${group.name}’s shared meal library. Meals added by every member appear here.` : "Manage your favorite meals in one place."}</p>
          </div>
            <Button className="meals__add-button" onClick={openCreate} disabled={groupLoading}><Icon name="plus" size={18} /> Add a meal</Button>
        </header>

        {groupError && <div className="alert alert--error">{groupError}</div>}
        {pageError && <div className="alert alert--error">{pageError}</div>}
        {reviewsError && <div className="alert alert--error">{reviewsError}</div>}

        {loading ? (
          <div className="empty"><p>Loading your meals...</p></div>
        ) : meals.length === 0 ? (
          <div className="empty meals__empty">
            <h2>No meals yet</h2>
            <p>Add a favorite recipe and it will show up here.</p>
            <div className="meals__empty-actions">
              <Button className="meals__add-button" onClick={openCreate}><Icon name="plus" size={18} /> Create your first meal</Button>
            </div>
          </div>
        ) : (
          <>
            <div className="meals__filters" role="search" aria-label="Filter meals">
              <label className="meals__filter-search"><Icon name="search" size={16} /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Filter by meal name" aria-label="Filter meals by name" /></label>
              <label>Category<select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="">All categories</option>{CATEGORIES.map((category) => <option key={category} value={category}>{mealCategoryLabel(category)}</option>)}</select></label>
              <label>Tag<select value={tagFilter} onChange={(event) => setTagFilter(event.target.value)}><option value="">All tags</option>{references.tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}</select></label>
            </div>
            {visibleMeals.length ? <ul className="lib__grid meal-grid">
            {visibleMeals.map((meal) => {
              const nutrition = nutritionByMeal.get(meal.id) || {
                calories: meal.calories ?? null,
                proteinGrams: meal.proteinGrams ?? null,
                carbohydratesGrams: meal.carbohydratesGrams ?? null,
                fatsGrams: meal.fatsGrams ?? null,
                fiberGrams: meal.fiberGrams ?? null,
              };
              const hasNutritionInfo = (Array.isArray(meal.ingredientDetails) && meal.ingredientDetails.length > 0)
                || (Array.isArray(meal.ingredients) && meal.ingredients.length > 0)
                || nutrition.calories != null
                || nutrition.proteinGrams != null
                || nutrition.carbohydratesGrams != null
                || nutrition.fatsGrams != null
                || nutrition.fiberGrams != null;
              return (
              <li key={meal.id}>
                <article className="lib-card meal-grid__card">
                  <MealImage src={meal.imageUrl} alt={meal.name} category={normalizeMealCategory(meal.category)} className="lib-card__img" />
                  <div className="lib-card__body">
                    <div className="lib-card__top">
                      <h2>{meal.name}</h2>
                      {meal.category && (
                        <span className={`cat-chip cat-chip--${normalizeMealCategory(meal.category)}`}>
                          {mealCategoryLabel(meal.category)}
                        </span>
                      )}
                    </div>
                    <p className="lib-card__desc">{meal.description || "No description yet."}</p>
                    {hasNutritionInfo && (
                      <p className="lib-card__kcal">
                        {nutrition.calories == null ? "Calories unavailable" : `${nutrition.calories} kcal`}
                        {` · ${nutrition.proteinGrams == null ? "protein unavailable" : `${nutrition.proteinGrams} g protein`}`}
                        {` · ${nutrition.carbohydratesGrams == null ? "glucides unavailable" : `${nutrition.carbohydratesGrams} g glucides`}`}
                        {` · ${nutrition.fatsGrams == null ? "lipides unavailable" : `${nutrition.fatsGrams} g lipides`}`}
                        {` · ${nutrition.fiberGrams == null ? "fibre unavailable" : `${nutrition.fiberGrams} g fibre`}`}
                      </p>
                    )}
                    {Array.isArray(meal.tagIds) && meal.tagIds.some(tagName) && (
                      <div className="lib-card__ingr">
                        {meal.tagIds.filter(tagName).map((id) => <span key={id} className="lib-card__chip lib-card__chip--tag">{tagName(id)}</span>)}
                      </div>
                    )}
                    {mealAllergenIds(meal).some(allergenName) && (
                      <div className="lib-card__ingr">
                        {mealAllergenIds(meal).filter(allergenName).map((id) => <span key={id} className="lib-card__chip lib-card__chip--allergen">⚠ {allergenName(id)}</span>)}
                      </div>
                    )}
                    {Array.isArray(meal.ingredients) && meal.ingredients.filter(Boolean).length > 0 && (
                      <>
                        <p className="lib-card__ingr-label">INGREDIENTS</p>
                        <div className="lib-card__ingr">
                          {meal.ingredients.filter(Boolean).slice(0, 4).map((ing, i) => <span key={`${ing}-${i}`} className="lib-card__chip">{ing}</span>)}
                          {meal.ingredients.filter(Boolean).length > 4 && <span className="lib-card__chip lib-card__chip--more">+{meal.ingredients.filter(Boolean).length - 4} more</span>}
                        </div>
                      </>
                    )}
                    {meal.userId === user.uid && (
                      <form className="meal-review" onSubmit={(event) => saveReview(event, meal)}>
                        <h3>Your rating</h3>
                        <div className="meal-review__stars" role="group" aria-label={`Rate ${meal.name} from 1 to 5 stars`}>
                          {[1, 2, 3, 4, 5].map((rating) => (
                            <button
                              key={rating}
                              type="button"
                              className={`meal-review__star${rating <= (reviewDrafts[meal.id]?.rating ?? reviewsByMeal.get(meal.id)?.rating ?? 0) ? " is-selected" : ""}`}
                              aria-label={`${rating} star${rating === 1 ? "" : "s"}`}
                              aria-pressed={(reviewDrafts[meal.id]?.rating ?? reviewsByMeal.get(meal.id)?.rating) === rating}
                              onClick={() => {
                                setReviewDrafts((current) => ({ ...current, [meal.id]: { ...current[meal.id], rating } }));
                                setReviewFeedback((current) => ({ ...current, [meal.id]: "" }));
                              }}
                            >★</button>
                          ))}
                          <span>
                            {(reviewDrafts[meal.id]?.rating ?? reviewsByMeal.get(meal.id)?.rating)
                              ? `${reviewDrafts[meal.id]?.rating ?? reviewsByMeal.get(meal.id)?.rating}/5`
                              : "Not rated"}
                          </span>
                        </div>
                        <label className="meal-review__comment">
                          <span>Comment (optional)</span>
                          <textarea
                            value={reviewDrafts[meal.id]?.comment ?? reviewsByMeal.get(meal.id)?.comment ?? ""}
                            maxLength={500}
                            rows={2}
                            placeholder="Share what you think about this meal..."
                            onChange={(event) => {
                              setReviewDrafts((current) => ({ ...current, [meal.id]: { ...current[meal.id], comment: event.target.value } }));
                              setReviewFeedback((current) => ({ ...current, [meal.id]: "" }));
                            }}
                          />
                        </label>
                        <div className="meal-review__footer">
                          <Button type="submit" variant="secondary" disabled={reviewSaving[meal.id]}>
                            {reviewSaving[meal.id] ? "Saving..." : reviewsByMeal.has(meal.id) ? "Update rating" : "Save rating"}
                          </Button>
                          <span className={reviewFeedback[meal.id]?.includes("saved") ? "meal-review__success" : "meal-review__error"} role="status">{reviewFeedback[meal.id]}</span>
                        </div>
                      </form>
                    )}
                    <div className="lib-card__actions">
                      {meal.isShared && meal.userId !== user.uid ? (
                        <p className="lib-card__desc">Shared recipe managed by the admin. Updates appear automatically.</p>
                      ) : meal.userId !== user.uid ? (
                        <p className="lib-card__desc">Shared with your group. Only the member who added it can edit or delete it.</p>
                      ) : (
                        <>
                          <Button variant="secondary" className="lib-card__btn" onClick={() => openEdit(meal)}>
                            <Icon name="edit" size={14} /> Modify
                          </Button>
                          <Button variant="danger-ghost" className="lib-card__btn" onClick={() => setMealToDelete(meal)}>
                            <Icon name="trash" size={14} /> Delete
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              </li>
              );
            })}
            </ul> : <div className="empty meals__empty"><h2>No matching meals</h2><p>Try a different name, category, or tag filter.</p><button type="button" className="link-button" onClick={() => { setSearch(""); setCategoryFilter(""); setTagFilter(""); }}>Clear filters</button></div>}
          </>
        )}
      </div>

      {editorOpen && (
        <div className="modal meal-modal" onMouseDown={(event) => event.target === event.currentTarget && !saving && closeEditor()}>
          <section className="meal-editor" role="dialog" aria-modal="true" aria-labelledby="meal-editor-title">
            <header className="meal-editor__header">
              <div>
                <h2 id="meal-editor-title">{editingMeal ? "Edit Meal" : "Add New Meal"}</h2>
                <p>{group ? "Add a recipe to the shared group meal library." : "Save a favorite recipe to your personal collection."}</p>
              </div>
              <button type="button" className="meal-editor__close" onClick={closeEditor} disabled={saving} aria-label="Close meal editor">
                <Icon name="close" size={18} />
              </button>
            </header>

            <form onSubmit={handleSubmit} className="meal-form">
              <div className="meal-editor__body">
                <section className="meal-form__section" aria-labelledby="meal-basic-title">
                  <h3 id="meal-basic-title" className="meal-form__section-title">Basic information</h3>
                  <div className="meal-form__basic">
                    <label className="meal-field">
                      <span>Meal Name <b>*</b></span>
                      <input name="name" value={form.name} onChange={handleFieldChange} maxLength={100} placeholder="e.g. Mediterranean Harvest Bowl" required />
                    </label>
                    <label className="meal-field">
                      <span>Category <b>*</b></span>
                      <select name="category" value={form.category} onChange={handleFieldChange} required>
                        <option value="" disabled>Select category</option>
                        {CATEGORIES.map((category) => <option key={category} value={category}>{mealCategoryLabel(category)}</option>)}
                      </select>
                    </label>
                  </div>
                  <label className="meal-field meal-field--wide">
                    <span>Meal Description</span>
                    <textarea name="description" value={form.description} onChange={handleFieldChange} maxLength={1000} rows={3} placeholder="Describe your meal, flavors, or serving recommendations..." />
                  </label>
                </section>

                <section className="meal-form__section" aria-labelledby="meal-image-title">
                  <h3 id="meal-image-title" className="meal-form__section-title">Meal photo</h3>
                  <label className={`meal-image-upload${form.previewUrl ? " has-image" : ""}`}>
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleImageChange} aria-label="Choose a meal image from your computer" />
                    {form.previewUrl ? (
                      <img src={form.previewUrl} alt="Meal preview" />
                    ) : (
                    <span className="meal-image-upload__prompt"><strong>Choose a photo of your dish</strong><span>JPG, PNG, or WEBP · up to 5 MB · landscape photos look best</span></span>
                    )}
                  </label>
                  {!form.clearImage && (editingMeal?.imageUrl || form.newFile) && (
                    <button type="button" className="link-button meal-image-upload__remove" onClick={removeCurrentImage}>Remove image</button>
                  )}
                  {uploadProgress > 0 && uploadProgress < 100 && (
                    <div className="upload-progress" aria-live="polite">
                      <div className="upload-progress__bar" style={{ width: `${uploadProgress}%` }} />
                    </div>
                  )}
                </section>

                <section className="meal-form__section" aria-labelledby="meal-ingredients-title">
                  <div className="meal-form__section-head">
                    <h3 id="meal-ingredients-title" className="meal-form__section-title">Ingredients</h3>
                    <button type="button" className="meal-add-ingredient" onClick={addIngredient}><Icon name="plus" size={15} /> Add Ingredient</button>
                  </div>
                  <div className="meal-ingredients">
                    {form.ingredients.map((ingredient, index) => (
                      <div className="meal-ingredient" key={index}>
                        <div className="meal-ingredient__row">
                          <label className="meal-ingredient__control meal-ingredient__control--name meal-ingredient__search">
                            <span>Ingredient</span>
                            <input
                              type="search"
                              value={ingredientSearch[index] ?? ingredient.name}
                              onChange={(event) => {
                                setIngredientSearch((current) => ({ ...current, [index]: event.target.value }));
                                patchIngredient(index, {
                                  ingredientId: "",
                                  name: event.target.value,
                                  ingredientGroup: "",
                                  caloriesPer100g: null,
                                  proteinPer100g: null,
                                  carbohydratesPer100g: null,
                                  fatsPer100g: null,
                                  fiberPer100g: null,
                                });
                                setIngredientListOpen((current) => ({ ...current, [index]: true }));
                              }}
                              onFocus={() => setIngredientListOpen((current) => ({ ...current, [index]: true }))}
                              onKeyDown={(event) => {
                                if (event.key === "Escape") setIngredientListOpen((current) => ({ ...current, [index]: false }));
                              }}
                              aria-label={`Search ingredient ${index + 1}`}
                              placeholder="Search English or French..."
                              autoComplete="off"
                            />
                            <select
                              className="meal-ingredient__group-filter"
                              value={ingredientGroupFilter[index] || "All"}
                              onChange={(event) => {
                                setIngredientGroupFilter((current) => ({ ...current, [index]: event.target.value }));
                                setIngredientListOpen((current) => ({ ...current, [index]: true }));
                              }}
                              aria-label={`Filter ingredient group ${index + 1}`}
                            >
                              <option value="All">All groups</option>
                              {ingredientGroups.map((group) => <option key={group} value={group}>{group}</option>)}
                            </select>
                            {ingredientListOpen[index] && String(ingredientSearch[index] || "").trim().length >= 2 && (
                              <div className="meal-ingredient__autocomplete" role="listbox">
                                <button
                                  type="button"
                                  className="meal-ingredient__autocomplete-close"
                                  aria-label={`Close ingredient results ${index + 1}`}
                                  onClick={() => setIngredientListOpen((current) => ({ ...current, [index]: false }))}
                                >
                                  <Icon name="close" size={14} />
                                </button>
                                {searchIngredientLibrary(index).map((item) => (
                                  <button
                                    type="button"
                                    role="option"
                                    key={item.id}
                                    onClick={() => {
                                      setIngredientSearch((current) => ({ ...current, [index]: item.name }));
                                      setIngredientListOpen((current) => ({ ...current, [index]: false }));
                                      patchIngredient(index, {
                                        ingredientGroup: item.group,
                                        ingredientId: item.id,
                                        name: item.name,
                                        allergenIds: item.allergenIds || [],
                                        quantityUnit: item.type === "unit" && item.weightPerUnit ? "unit" : "g",
                                        caloriesPer100g: item.caloriesPer100g ?? null,
                                        proteinPer100g: item.proteinPer100g ?? null,
                                        carbohydratesPer100g: item.carbohydratesPer100g ?? null,
                                        fatsPer100g: item.fatsPer100g ?? null,
                                        fiberPer100g: item.fiberPer100g ?? null,
                                      });
                                    }}
                                  >
                                    <span>{item.emoji || "🍽️"} <b>{item.name}</b>{item.frenchName && item.frenchName !== item.name ? ` · ${item.frenchName}` : ""}</span>
                                    <small>{item.caloriesPer100g != null ? `${item.caloriesPer100g} kcal / 100 g` : "Calories unavailable"}</small>
                                  </button>
                                ))}
                                {!searchIngredientLibrary(index).length && (
                                  <button type="button" onClick={() => {
                                    patchIngredient(index, { ingredientId: "", name: ingredientSearch[index], ingredientGroup: CUSTOM_INGREDIENT_GROUP });
                                    setIngredientListOpen((current) => ({ ...current, [index]: false }));
                                  }}>Use “{ingredientSearch[index]}” as a custom ingredient</button>
                                )}
                              </div>
                            )}
                          </label>
                          <label className="meal-ingredient__control meal-ingredient__control--quantity">
                            <span>{ingredient.quantityUnit === "unit" ? "Quantity (units)" : "Quantity (g)"}</span>
                            <input
                              type="number"
                              min="0.1"
                              max="1000000"
                              step="any"
                              inputMode="decimal"
                              value={(() => {
                                if (ingredient.quantityUnit !== "unit") return ingredient.quantityGrams;
                                const reference = references.ingredients.find((item) => item.id === ingredient.ingredientId);
                                const weight = Number(reference?.weightPerUnit);
                                return weight > 0 && Number(ingredient.quantityGrams) > 0
                                  ? String(Math.round((Number(ingredient.quantityGrams) / weight) * 100) / 100)
                                  : ingredient.quantityGrams;
                              })()}
                              onChange={(event) => {
                                if (ingredient.quantityUnit === "unit") {
                                  const reference = references.ingredients.find((item) => item.id === ingredient.ingredientId);
                                  const weight = Number(reference?.weightPerUnit);
                                  const units = Number(event.target.value);
                                  patchIngredient(index, {
                                    quantityGrams: weight > 0 && Number.isFinite(units) ? String(units * weight) : event.target.value,
                                  });
                                } else {
                                  patchIngredient(index, { quantityGrams: event.target.value });
                                }
                              }}
                              aria-label={`Quantity for ingredient ${index + 1}`}
                              placeholder={ingredient.quantityUnit === "unit" ? "e.g. 2" : "e.g. 150"}
                            />
                          </label>
                          <button className="meal-ingredient__remove" type="button" onClick={() => removeIngredient(index)} aria-label={`Remove ingredient ${index + 1}`} disabled={form.ingredients.length === 1 && !ingredient.name}>
                            <Icon name="trash" size={16} />
                          </button>
                        </div>
                        {references.allergens.length > 0 && (
                          <div className="meal-pick meal-pick--allergens" role="group" aria-label={`Allergens for ingredient ${index + 1}`}>
                            <span className="meal-pick__label">Allergens</span>
                            {references.allergens.map((allergen) => (
                              <label key={allergen.id} className={`meal-pick__option meal-pick__option--allergen${ingredient.allergenIds.includes(allergen.id) ? " is-on" : ""}`}>
                                <input type="checkbox" checked={ingredient.allergenIds.includes(allergen.id)} onChange={() => toggleIngredientAllergen(index, allergen.id)} />
                                <span>{allergen.name}</span>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                <section className="meal-form__section" aria-labelledby="meal-extra-title">
                  <h3 id="meal-extra-title" className="meal-form__section-title">Nutrition &amp; tags</h3>
                  <div className="meal-nutrition-summary" aria-live="polite" role="status">
                    <div className="meal-nutrition-summary__title">
                      <strong>Auto-calculated total</strong>
                      <span>Updates with ingredient quantities</span>
                    </div>
                    <div className="meal-nutrition-summary__grid">
                      <div><span>Calories</span><strong>{nutritionPreview.calories == null ? "Unavailable" : `${nutritionPreview.calories} kcal`}</strong></div>
                      <div><span>Protein</span><strong>{nutritionPreview.proteinGrams == null ? "Unavailable" : `${nutritionPreview.proteinGrams} g`}</strong></div>
                      <div><span>Glucides</span><strong>{nutritionPreview.carbohydratesGrams == null ? "Unavailable" : `${nutritionPreview.carbohydratesGrams} g`}</strong></div>
                      <div><span>Lipides</span><strong>{nutritionPreview.fatsGrams == null ? "Unavailable" : `${nutritionPreview.fatsGrams} g`}</strong></div>
                      <div><span>Fibre</span><strong>{nutritionPreview.fiberGrams == null ? "Unavailable" : `${nutritionPreview.fiberGrams} g`}</strong></div>
                    </div>
                  </div>
                  {references.tags.length > 0 ? (
                    <div className="meal-pick" role="group" aria-label="Meal tags">
                      <span className="meal-pick__label">Tags</span>
                      {references.tags.map((tag) => (
                        <label key={tag.id} className={`meal-pick__option${form.tagIds.includes(tag.id) ? " is-on" : ""}`} title={tag.description || undefined}>
                          <input type="checkbox" checked={form.tagIds.includes(tag.id)} onChange={() => toggleTag(tag.id)} />
                          <span>{tag.name}</span>
                        </label>
                      ))}
                    </div>
                  ) : <p className="meal-pick__empty">No tags available yet.</p>}
                  {referencesError && <p className="field__msg field__msg--error" role="alert">{referencesError}</p>}
                </section>

                <section className="meal-form__section">
                  <label className="meal-field meal-field--wide">
                    <span className="meal-form__section-title">Preparation instructions</span>
                    <textarea name="preparationInstructions" value={form.preparationInstructions} onChange={handleFieldChange} maxLength={3000} rows={4} placeholder="Write step-by-step preparation instructions here (e.g., 1. Rinse the quinoa under cold water. 2. Roast the seasoned cherry tomatoes at 200°C for 15 minutes...)" />
                  </label>
                </section>
                {formError && <p className="field__msg field__msg--error" role="alert">{formError}</p>}
              </div>

              <footer className="meal-editor__footer">
                <button type="button" className="btn btn--secondary" onClick={closeEditor} disabled={saving}>Cancel</button>
                <Button type="submit" loading={saving} disabled={saving}>Save Meal</Button>
              </footer>
            </form>
          </section>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(mealToDelete)}
        title="Delete meal"
        message={mealToDelete ? `Delete “${mealToDelete.name}”? This cannot be undone.` : "Delete this meal?"}
        confirmLabel="Delete"
        danger
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setMealToDelete(null)}
      />
    </main>
  );
}
