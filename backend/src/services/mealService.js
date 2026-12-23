import admin from "firebase-admin";
import { db } from "../config/firebaseAdmin.js";
import { HttpError } from "../utils/httpError.js";
import { deleteImageByUrl } from "./cloudinaryService.js";
import { calculateMealNutrition } from "../../../shared/nutrition.mjs";

const MEAL_CATEGORIES = new Set(["starter", "main", "dessert"]);
const LEGACY_MEAL_CATEGORIES = { entree: "starter", plat: "main" };
const MAX_INGREDIENTS = 80;
const MAX_CALORIES = 100000;
const MAX_PROTEIN_GRAMS = 100000;
const MAX_CARBOHYDRATES_GRAMS = 100000;
const MAX_FATS_GRAMS = 100000;
const MAX_INGREDIENT_QUANTITY_GRAMS = 1000000;

function boundedString(value, label, max, optional = false) {
  if (optional && (value == null || value === "")) return "";
  if (typeof value !== "string" || value.length > max) {
    throw new HttpError(400, `${label} must be a string of at most ${max} characters.`);
  }
  return value.trim();
}

function stringIds(value, label, max) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > max || value.some((id) => typeof id !== "string" || id.length > 128)) {
    throw new HttpError(400, `${label} is invalid.`);
  }
  return [...new Set(value)];
}

async function prepareMeal(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new HttpError(400, "Meal details are required.");
  const name = boundedString(input.name, "Meal name", 100);
  const enteredCategory = boundedString(input.category, "Meal category", 20).toLowerCase();
  const category = LEGACY_MEAL_CATEGORIES[enteredCategory] || enteredCategory;
  if (!name || !MEAL_CATEGORIES.has(category)) throw new HttpError(400, "A meal needs a name and a valid category.");
  const description = boundedString(input.description, "Description", 1000, true);
  const preparationInstructions = boundedString(input.preparationInstructions, "Preparation instructions", 3000, true);
  const imageUrl = boundedString(input.imageUrl, "Image URL", 2000, true);
  if (!Array.isArray(input.ingredientDetails) || input.ingredientDetails.length > MAX_INGREDIENTS) {
    throw new HttpError(400, "Meal ingredients are invalid.");
  }

  const ingredientIds = [...new Set(input.ingredientDetails
    .map((item) => item?.ingredientId)
    .filter((id) => typeof id === "string" && id))];
  if (ingredientIds.some((id) => id.length > 128 || id.includes("/"))) {
    throw new HttpError(400, "An ingredient reference is invalid.");
  }
  const ingredientSnapshots = await Promise.all(ingredientIds.map((id) => db.collection("ingredients").doc(id).get()));
  const ingredientById = new Map(ingredientSnapshots.map((snapshot) => [snapshot.id, snapshot]));

  const details = [];
  for (const item of input.ingredientDetails) {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new HttpError(400, "Meal ingredients are invalid.");
    const allergenIds = stringIds(item.allergenIds, "Ingredient allergens", 50);
    const enteredName = boundedString(item.name, "Ingredient name", 100);
    if (!enteredName) throw new HttpError(400, "Ingredient name is required.");
    const quantityGrams = Number(item.quantityGrams);
    if (!Number.isFinite(quantityGrams) || quantityGrams <= 0 || quantityGrams > MAX_INGREDIENT_QUANTITY_GRAMS) {
      throw new HttpError(400, `Ingredient quantity must be greater than 0 and no more than ${MAX_INGREDIENT_QUANTITY_GRAMS} g.`);
    }

    const ingredientId = item.ingredientId == null || item.ingredientId === ""
      ? ""
      : boundedString(item.ingredientId, "Ingredient reference", 128);
    if (ingredientId.includes("/")) throw new HttpError(400, "An ingredient reference is invalid.");
    const ingredientSnapshot = ingredientId ? ingredientById.get(ingredientId) : null;
    if (ingredientId && !ingredientSnapshot?.exists) throw new HttpError(400, "This ingredient is no longer in the admin library.");

    const ingredient = ingredientSnapshot?.data();
    details.push({
      ...(ingredientSnapshot ? { ingredientId: ingredientSnapshot.id } : {}),
      name: ingredient?.name || enteredName,
      allergenIds,
      quantityGrams,
      quantityUnit: item.quantityUnit || "g",
      ...(item.caloriesPer100g != null ? { caloriesPer100g: item.caloriesPer100g } : {}),
      ...(item.proteinPer100g != null ? { proteinPer100g: item.proteinPer100g } : {}),
      ...(item.carbohydratesPer100g != null ? { carbohydratesPer100g: item.carbohydratesPer100g } : {}),
      ...(item.fatsPer100g != null ? { fatsPer100g: item.fatsPer100g } : {}),
      ...(item.fiberPer100g != null ? { fiberPer100g: item.fiberPer100g } : {}),
    });
  }

  const nutrition = calculateMealNutrition(
    details,
    new Map([...ingredientById].map(([id, snapshot]) => [id, snapshot.data()])),
  );
  if (nutrition.calories != null && nutrition.calories > MAX_CALORIES) {
    throw new HttpError(400, `Calculated meal calories cannot exceed ${MAX_CALORIES}.`);
  }
  if (nutrition.proteinGrams != null && nutrition.proteinGrams > MAX_PROTEIN_GRAMS) {
    throw new HttpError(400, `Calculated meal protein cannot exceed ${MAX_PROTEIN_GRAMS} g.`);
  }
  if (nutrition.carbohydratesGrams != null && nutrition.carbohydratesGrams > MAX_CARBOHYDRATES_GRAMS) {
    throw new HttpError(400, `Calculated meal carbohydrates cannot exceed ${MAX_CARBOHYDRATES_GRAMS} g.`);
  }
  if (nutrition.fatsGrams != null && nutrition.fatsGrams > MAX_FATS_GRAMS) {
    throw new HttpError(400, `Calculated meal fat cannot exceed ${MAX_FATS_GRAMS} g.`);
  }

  return {
    name,
    category,
    description,
    calories: nutrition.calories,
    proteinGrams: nutrition.proteinGrams,
    carbohydratesGrams: nutrition.carbohydratesGrams,
    fatsGrams: nutrition.fatsGrams,
    ingredients: details.map((item) => item.name),
    ingredientDetails: details,
    allergenIds: stringIds(input.allergenIds, "Meal allergens", 50),
    tagIds: stringIds(input.tagIds, "Meal tags", 30),
    preparationInstructions,
    imageUrl,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };
}

export async function createMeal(uid, input) {
  const data = await prepareMeal(input);
  data.userId = uid;
  data.createdAt = admin.firestore.FieldValue.serverTimestamp();
  const created = await db.collection("meals").add(data);
  return {
    id: created.id,
    calories: data.calories,
    proteinGrams: data.proteinGrams,
    carbohydratesGrams: data.carbohydratesGrams,
    fatsGrams: data.fatsGrams,
  };
}

export async function updateMeal(uid, mealId, input) {
  const ref = db.collection("meals").doc(mealId);
  const snapshot = await ref.get();
  if (!snapshot.exists) throw new HttpError(404, "Meal not found.");
  if (snapshot.data().userId !== uid) throw new HttpError(403, "You can only update your own meals.");
  const data = await prepareMeal(input);
  // Remove fields from the previous calorie model that no longer exist.
  data.caloriesSource = admin.firestore.FieldValue.delete();
  data.nutrition = admin.firestore.FieldValue.delete();
  data.nutritionalValues = admin.firestore.FieldValue.delete();
  data.proteins = admin.firestore.FieldValue.delete();
  data.carbohydrates = admin.firestore.FieldValue.delete();
  data.fats = admin.firestore.FieldValue.delete();
  await ref.update(data);
  return {
    id: mealId,
    calories: data.calories,
    proteinGrams: data.proteinGrams,
    carbohydratesGrams: data.carbohydratesGrams,
    fatsGrams: data.fatsGrams,
  };
}

export async function cleanupImage(imageUrl) {
  let imageDeleted = false;
  try { imageDeleted = await deleteImageByUrl(imageUrl); }
  catch (error) { console.error("Cloudinary cleanup failed:", error.message); }
  return { deleted: imageDeleted };
}

// Deletes a meal owned by `uid` and, best effort, its Cloudinary image.
// The Admin SDK bypasses Firestore rules, so ownership is checked here.
export async function deleteMeal(uid, mealId) {
  const ref = db.collection("meals").doc(mealId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpError(404, "Meal not found.");
  const meal = snap.data();
  if (meal.userId !== uid) throw new HttpError(403, "You can only delete your own meals.");

  if (meal.groupId) {
    const groupPlans = await db.collection("groups").doc(meal.groupId)
      .collection("plannings").where("mealId", "==", mealId).get();
    for (let offset = 0; offset < groupPlans.docs.length; offset += 450) {
      const batch = db.batch();
      groupPlans.docs.slice(offset, offset + 450).forEach((planning) => batch.delete(planning.ref));
      await batch.commit();
    }
  }
  const [personalPlans, reviews] = await Promise.all([
    db.collection("plannings").where("mealId", "==", mealId).get(),
    db.collection("reviews").where("mealId", "==", mealId).get(),
  ]);
  for (const snapshot of [personalPlans, reviews]) {
    for (let offset = 0; offset < snapshot.docs.length; offset += 450) {
      const batch = db.batch();
      snapshot.docs.slice(offset, offset + 450).forEach((item) => batch.delete(item.ref));
      await batch.commit();
    }
  }
  await ref.delete();

  let imageDeleted = false;
  try { imageDeleted = await deleteImageByUrl(meal.imageUrl); }
  catch (e) { console.error("Cloudinary cleanup failed:", e.message); } // the meal is already deleted: do not fail the request
  return { deleted: true, imageDeleted };
}
