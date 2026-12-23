import { collection, getDocs } from "firebase/firestore";
import { db, firebaseConfigError } from "../firebase";
import { MEAL_CATEGORIES, mealCategoryLabel, normalizeMealCategory } from "../data/mealCategories";
import { adminEmails } from "../utils/adminAccess";
import { relationNames } from "./adminDataUtils";
import { calculateMealNutrition } from "../../../shared/nutrition.mjs";

const toIsoDate = (value) => {
  if (!value) return null;
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const newestFirst = (a, b) =>
  (Date.parse(b.createdAt || "") || 0) - (Date.parse(a.createdAt || "") || 0);

let adminDashboardPromise = null;
let adminDashboardExpiresAt = 0;
const ADMIN_DASHBOARD_TTL_MS = 60 * 1000;

async function loadAdminDashboardData() {
  if (!db) throw new Error(firebaseConfigError || "Firestore is not configured.");

  const [usersSnapshot, mealsSnapshot, reviewsSnapshot, categoriesSnapshot, tagsSnapshot, allergensSnapshot, ingredientsSnapshot] = await Promise.all([
    getDocs(collection(db, "users")),
    getDocs(collection(db, "meals")),
    getDocs(collection(db, "reviews")),
    getDocs(collection(db, "categories")),
    getDocs(collection(db, "tags")),
    getDocs(collection(db, "allergens")),
    getDocs(collection(db, "ingredients")),
  ]);
  const adminEmailSet = new Set(adminEmails());
  const categoryReferences = categoriesSnapshot.docs.map((categoryDoc) => ({
    id: categoryDoc.id,
    name: categoryDoc.data().name,
    mealCategoryKey: categoryDoc.data().mealCategoryKey,
  }));
  const tagReferences = tagsSnapshot.docs.map((tagDoc) => ({
    id: tagDoc.id,
    name: tagDoc.data().name,
  }));
  const allergenReferences = allergensSnapshot.docs.map((allergenDoc) => ({
    id: allergenDoc.id,
    name: allergenDoc.data().name,
  }));
  const ingredientById = new Map(ingredientsSnapshot.docs.map((ingredientDoc) => [ingredientDoc.id, ingredientDoc.data()]));
  const categoryNames = new Map(categoryReferences.map((category) => [category.id, category.name]));
  const users = usersSnapshot.docs.map((userDoc) => {
    const user = userDoc.data();
    const email = String(user.email || "");
    return {
      id: userDoc.id,
      name: user.displayName || email || "Unnamed account",
      email,
      role: adminEmailSet.has(email.toLowerCase()) || user.role === "admin" ? "Admin" : "Member",
      emailVerified: user.emailVerified === true,
      createdAt: toIsoDate(user.createdAt),
    };
  }).filter((user) => user.emailVerified);
  const userById = new Map(usersSnapshot.docs.map((userDoc) => {
    const user = userDoc.data();
    return [userDoc.id, {
      name: user.displayName || user.email || "Member",
      email: user.email || "",
    }];
  }));
  const mealById = new Map(mealsSnapshot.docs.map((mealDoc) => [mealDoc.id, mealDoc.data().name || "Untitled meal"]));
  const reviews = reviewsSnapshot.docs.map((reviewDoc) => {
    const review = reviewDoc.data();
    const reviewer = userById.get(review.userId) || {};
    return {
      id: reviewDoc.id,
      userId: review.userId,
      mealName: mealById.get(review.mealId) || "Meal no longer available",
      reviewerName: reviewer.name || "Member",
      reviewerEmail: reviewer.email,
      rating: Number(review.rating) || 0,
      comment: String(review.comment || ""),
      createdAt: toIsoDate(review.updatedAt || review.createdAt),
    };
  }).sort(newestFirst);
  const meals = mealsSnapshot.docs.map((mealDoc) => {
    const meal = mealDoc.data();
    const storedNutrition = {
      calories: meal.calories ?? meal.nutritionalValues?.calories ?? meal.nutrition?.calories ?? null,
      proteinGrams: meal.proteinGrams ?? null,
      carbohydratesGrams: meal.carbohydratesGrams ?? null,
      fatsGrams: meal.fatsGrams ?? null,
    };
    const details = Array.isArray(meal.ingredientDetails) ? meal.ingredientDetails : [];
    const hasQuantities = details.some((ingredient) => ingredient.quantityGrams != null);
    const nutrition = hasQuantities ? calculateMealNutrition(details, ingredientById) : storedNutrition;
    const categoryValue = meal.category || meal.categoryName || "";
    const rawCategory = categoryValue || meal.categoryId || "";
    const categoryKey = normalizeMealCategory(rawCategory);
    const ingredientAllergenIds = Array.isArray(meal.ingredientDetails)
      ? meal.ingredientDetails.flatMap((item) => Array.isArray(item?.allergenIds) ? item.allergenIds : [])
      : [];
    return {
      id: mealDoc.id,
      userId: meal.userId || "",
      name: meal.name || "Untitled meal",
      category: MEAL_CATEGORIES.some((category) => category.id === categoryKey)
        ? mealCategoryLabel(categoryKey)
        : categoryNames.get(categoryValue) || categoryNames.get(meal.categoryId) || rawCategory,
      imageUrl: meal.imageUrl || "",
      calories: nutrition.calories === "" || nutrition.calories == null || !Number.isFinite(Number(nutrition.calories)) ? null : Number(nutrition.calories),
      proteinGrams: nutrition.proteinGrams == null || !Number.isFinite(Number(nutrition.proteinGrams)) ? null : Number(nutrition.proteinGrams),
      carbohydratesGrams: nutrition.carbohydratesGrams == null || !Number.isFinite(Number(nutrition.carbohydratesGrams)) ? null : Number(nutrition.carbohydratesGrams),
      fatsGrams: nutrition.fatsGrams == null || !Number.isFinite(Number(nutrition.fatsGrams)) ? null : Number(nutrition.fatsGrams),
      tags: relationNames(meal.tags || meal.tagNames, meal.tagIds, tagReferences),
      allergens: relationNames(meal.allergens || meal.allergenNames, [...new Set([...(Array.isArray(meal.allergenIds) ? meal.allergenIds : []), ...ingredientAllergenIds])], allergenReferences),
      createdAt: toIsoDate(meal.createdAt),
    };
  });
  // Every ingredient used in any user's meal (plus the admin library), with how many meals use it.
  const allergenById = new Map(allergenReferences.map((item) => [item.id, item.name]));
  const ingredientUsage = new Map();
  const touchIngredient = (rawName, mealId, allergenNames = []) => {
    const name = String(rawName || "").trim();
    if (!name) return;
    const key = name.toLowerCase();
    const entry = ingredientUsage.get(key) || { name, meals: new Set(), allergens: new Set() };
    if (mealId) entry.meals.add(mealId);
    allergenNames.forEach((allergen) => allergen && entry.allergens.add(allergen));
    ingredientUsage.set(key, entry);
  };
  ingredientsSnapshot.docs.forEach((ingredientDoc) => touchIngredient(ingredientDoc.data().name, null));
  mealsSnapshot.docs.forEach((mealDoc) => {
    const meal = mealDoc.data();
    if (Array.isArray(meal.ingredientDetails) && meal.ingredientDetails.length) {
      meal.ingredientDetails.forEach((item) => touchIngredient(
        item?.name,
        mealDoc.id,
        (Array.isArray(item?.allergenIds) ? item.allergenIds : []).map((id) => allergenById.get(id)),
      ));
    } else if (Array.isArray(meal.ingredients)) {
      meal.ingredients.forEach((item) => touchIngredient(typeof item === "string" ? item : item?.name, mealDoc.id));
    }
  });
  const ingredients = [...ingredientUsage.values()]
    .map((entry) => ({ name: entry.name, count: entry.meals.size, allergens: [...entry.allergens] }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const categories = new Map(MEAL_CATEGORIES.map((category) => [category.name, 0]));
  categoryReferences
    .map((category) => category.name)
    .filter(Boolean)
    .filter((name) => !MEAL_CATEGORIES.some((category) => category.id === normalizeMealCategory(name)))
    .forEach((name) => categories.set(name, 0));
  meals.forEach((meal) => {
    if (meal.category) categories.set(meal.category, (categories.get(meal.category) || 0) + 1);
  });
  const categoryCounts = [...categories].map(([name, count]) => ({ name, count }));
  const savedTags = tagsSnapshot.docs.map((tagDoc) => tagDoc.data().name).filter(Boolean);
  const savedAllergens = allergensSnapshot.docs.map((allergenDoc) => allergenDoc.data().name).filter(Boolean);
  const tags = [...new Set([...savedTags, ...meals.flatMap((meal) => meal.tags)])];
  const allergens = [...new Set([...savedAllergens, ...meals.flatMap((meal) => meal.allergens)])];

  return {
    totalUsers: users.length,
    totalMeals: meals.length,
    totalReviews: reviews.length,
    averageRating: reviews.length ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length : null,
    recentReviews: reviews.slice(0, 10),
    reviews,
    users,
    meals,
    totalCategories: categoryCounts.length,
    totalTags: tags.length,
    totalAllergens: allergens.length,
    totalIngredients: ingredients.length,
    ingredients,
    categoryCounts,
    tags,
    allergens,
    recentUsers: users.sort(newestFirst).slice(0, 4),
    recentMeals: meals.sort(newestFirst).slice(0, 4),
  };
}

export function getAdminDashboardData() {
  const now = Date.now();
  if (adminDashboardPromise && now < adminDashboardExpiresAt) return adminDashboardPromise;
  adminDashboardPromise = loadAdminDashboardData().catch((error) => {
    adminDashboardPromise = null;
    throw error;
  });
  adminDashboardExpiresAt = now + ADMIN_DASHBOARD_TTL_MS;
  return adminDashboardPromise;
}
