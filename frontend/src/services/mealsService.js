// Firestore services for meals, plannings, and reviews.
// Images are uploaded to Cloudinary.
// Firestore stores the image URL.

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where
} from "firebase/firestore";

import { db } from "../firebase";
import { ApiError, apiRequest } from "./apiClient";
import { recordActivity } from "./activityLogService";
import { uploadImage } from "./cloudinaryService";
import { CATEGORIES, normalizeMealCategory } from "../data/mealCategories";
import { firestoreReadsPaused, recordFirestoreUsageError } from "./firebaseUsageGuard";

// Available categories and planning slots
export { CATEGORIES };
export const SLOTS = ["dejeuner", "diner"];

const mealSubscriptions = new Map();
const planningSubscriptions = new Map();
const reviewSubscriptions = new Map();

// Generic Firestore functions
const list = async (name, uid, order) => {
  const q = query(
    collection(db, name),
    where("userId", "==", uid),
    ...(order ? [orderBy(order, "desc")] : [])
  );

  return (await getDocs(q)).docs.map((d) => ({
    id: d.id,
    ...d.data()
  }));
};

const create = (name, uid, data) =>
  addDoc(collection(db, name), {
    ...data,
    userId: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

const update = (name, id, data) =>
  updateDoc(doc(db, name, id), {
    ...data,
    updatedAt: serverTimestamp()
  });

const remove = (name, id) =>
  deleteDoc(doc(db, name, id));

// Subscribe to meals in real time
export const subscribeMeals = (uid, onChange, onError = (error) => console.error("Failed to load meals:", error), groupId = null) => {
  const key = `${uid}|${groupId || "personal"}`;
  let entry = mealSubscriptions.get(key);
  if (firestoreReadsPaused()) {
    onChange([]);
    return () => {};
  }
  if (!entry) {
    entry = { subscribers: new Set(), unsubscribe: null, value: null, failed: false };
    mealSubscriptions.set(key, entry);
    const ownedQuery = query(collection(db, "meals"), where("userId", "==", uid));
    const sharedQuery = query(collection(db, "meals"), where("isShared", "==", true));
    const groupMealsQuery = groupId ? query(collection(db, "meals"), where("groupId", "==", groupId)) : null;
    let ownedMeals = [];
    let sharedMeals = [];
    let groupMeals = [];
    let ownedReady = false;
    let sharedReady = false;
    let groupMealsReady = !groupMealsQuery;
    const emit = () => {
      if (entry.failed || !ownedReady || !sharedReady || !groupMealsReady) return;
      entry.value = [...new Map([...ownedMeals, ...sharedMeals, ...groupMeals].map((meal) => [meal.id, meal])).values()];
      entry.subscribers.forEach((subscriber) => subscriber.onChange(entry.value));
    };
    const mapMeals = (snapshot) => snapshot.docs.map((item) => ({
      id: item.id,
      ...item.data(),
      category: normalizeMealCategory(item.data().category),
    }));
    const handleError = (error) => {
      if (entry.failed) return;
      entry.failed = true;
      recordFirestoreUsageError(error);
      entry.subscribers.forEach((subscriber) => subscriber.onError(error));
    };
    const unsubscribeOwned = onSnapshot(ownedQuery, (snapshot) => {
      ownedMeals = mapMeals(snapshot);
      ownedReady = true;
      emit();
    }, handleError);
    const unsubscribeShared = onSnapshot(sharedQuery, (snapshot) => {
      sharedMeals = mapMeals(snapshot);
      sharedReady = true;
      emit();
    }, handleError);
    const unsubscribeGroupMeals = groupMealsQuery ? onSnapshot(groupMealsQuery, (snapshot) => {
      groupMeals = mapMeals(snapshot);
      groupMealsReady = true;
      emit();
    }, handleError) : () => {};
    entry.unsubscribe = () => {
      unsubscribeOwned();
      unsubscribeShared();
      unsubscribeGroupMeals();
    };
  }
  const subscriber = { onChange, onError };
  entry.subscribers.add(subscriber);
  if (entry.value) onChange(entry.value);
  return () => {
    entry.subscribers.delete(subscriber);
    if (!entry.subscribers.size) {
      entry.unsubscribe?.();
      mealSubscriptions.delete(key);
    }
  };
};

// Subscribe to plannings in real time (same shape as subscribeMeals; no orderBy to avoid a composite index).
export const subscribePlannings = (uid, onChange, onError = (error) => {
  console.error("Failed to load plannings:", error);
  onChange([]);
}, groupId = null) => {
  const key = `${uid}|${groupId || "personal"}`;
  let entry = planningSubscriptions.get(key);
  if (firestoreReadsPaused()) {
    onChange([]);
    return () => {};
  }
  if (!entry) {
    entry = { subscribers: new Set(), unsubscribe: null, value: null };
    planningSubscriptions.set(key, entry);
    const q = groupId
      ? collection(db, "groups", groupId, "plannings")
      : query(collection(db, "plannings"), where("userId", "==", uid));
    entry.unsubscribe = onSnapshot(q, (snapshot) => {
      entry.value = snapshot.docs.map((d) => ({
      id: d.id,
      ...d.data(),
      category: normalizeMealCategory(d.data().category),
      }));
      entry.subscribers.forEach((subscriber) => subscriber.onChange(entry.value));
    }, (error) => {
      recordFirestoreUsageError(error);
      entry.subscribers.forEach((subscriber) => subscriber.onError(error));
    });
  }
  const subscriber = { onChange, onError };
  entry.subscribers.add(subscriber);
  if (entry.value) onChange(entry.value);
  return () => {
    entry.subscribers.delete(subscriber);
    if (!entry.subscribers.size) {
      entry.unsubscribe?.();
      planningSubscriptions.delete(key);
    }
  };
};

// Upload meal image to Cloudinary
export const uploadMealImage = async (file, uid, onProgress) => {
  if (!file) return "";

  if (!file.type.startsWith("image/")) {
    throw new Error("Please select a valid image.");
  }

  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Image size must not exceed 5 MB.");
  }

  if (onProgress) {
    onProgress(0);
  }

  const imageUrl = await uploadImage(file);

  if (onProgress) {
    onProgress(100);
  }

  return imageUrl;
};

// Images replaced while editing a meal are not deleted from Cloudinary (only images of deleted meals are).
export const deleteMealImageByUrl = async (url) => {
  if (!url) return false;
  try {
    const result = await apiRequest("/meals/images/cleanup", {
      method: "DELETE",
      body: { imageUrl: url },
    });
    return result.deleted === true;
  } catch (error) {
    console.error("Cloudinary cleanup failed:", error);
    return false;
  }
};

// Meals
// Structure: { name, category, description, ingredients, imageUrl }

function mealWriteData(meal) {
  const name = String(meal.name || "").trim();
  const category = normalizeMealCategory(meal.category);
  if (!name || !CATEGORIES.includes(category)) {
    throw new Error("A meal needs a name and a category.");
  }

  const calories = meal.calories == null || meal.calories === "" ? null : Number(meal.calories);
  if (calories !== null && (!Number.isFinite(calories) || calories < 0 || calories > 100000)) {
    throw new Error("Meal calories must be between 0 and 100000.");
  }
  const proteinGrams = meal.proteinGrams == null || meal.proteinGrams === "" ? null : Number(meal.proteinGrams);
  if (proteinGrams !== null && (!Number.isFinite(proteinGrams) || proteinGrams < 0 || proteinGrams > 100000)) {
    throw new Error("Meal protein must be between 0 and 100000 grams.");
  }
  const carbohydratesGrams = meal.carbohydratesGrams == null || meal.carbohydratesGrams === "" ? null : Number(meal.carbohydratesGrams);
  if (carbohydratesGrams !== null && (!Number.isFinite(carbohydratesGrams) || carbohydratesGrams < 0 || carbohydratesGrams > 100000)) {
    throw new Error("Meal carbohydrates must be between 0 and 100000 grams.");
  }
  const fatsGrams = meal.fatsGrams == null || meal.fatsGrams === "" ? null : Number(meal.fatsGrams);
  if (fatsGrams !== null && (!Number.isFinite(fatsGrams) || fatsGrams < 0 || fatsGrams > 100000)) {
    throw new Error("Meal fat must be between 0 and 100000 grams.");
  }
  const fiberGrams = meal.fiberGrams == null || meal.fiberGrams === "" ? null : Number(meal.fiberGrams);
  if (fiberGrams !== null && (!Number.isFinite(fiberGrams) || fiberGrams < 0 || fiberGrams > 100000)) {
    throw new Error("Meal fiber must be between 0 and 100000 grams.");
  }

  const ingredientDetails = (Array.isArray(meal.ingredientDetails) ? meal.ingredientDetails : []).map((ingredient) => {
    const quantityGrams = Number(ingredient.quantityGrams);
    if (!Number.isFinite(quantityGrams) || quantityGrams <= 0 || quantityGrams > 1000000) {
      throw new Error("Each ingredient needs a quantity in grams greater than 0 and no more than 1,000,000.");
    }
    return { ...ingredient, quantityGrams };
  });
  return {
    name,
    category,
    description: String(meal.description || "").trim(),
    calories,
    proteinGrams,
    carbohydratesGrams,
    fatsGrams,
    fiberGrams,
    ingredients: ingredientDetails.map((ingredient) => String(ingredient.name || "").trim()),
    ingredientDetails,
    allergenIds: Array.isArray(meal.allergenIds) ? [...new Set(meal.allergenIds)] : [],
    tagIds: Array.isArray(meal.tagIds) ? [...new Set(meal.tagIds)] : [],
    preparationInstructions: String(meal.preparationInstructions || "").trim(),
    imageUrl: String(meal.imageUrl || ""),
  };
}

export const listMeals = (uid) =>
  list("meals", uid);

export const addMeal = async (uid, meal, groupId = null) => {
  const created = await create("meals", uid, {
    ...mealWriteData(meal),
    ...(groupId ? { groupId } : {}),
  });
  await recordActivity("meal_add", meal.name);
  return created;
};

export const updateMeal = async (id, meal, groupId = null) => {
  await update("meals", id, {
    ...mealWriteData(meal),
    ...(groupId ? { groupId } : {}),
  });
  await recordActivity("meal_edit", meal.name);
};

// Deleting a meal goes through the Express backend, which also removes the image from Cloudinary
// (that needs the Cloudinary API secret, which must never be in the browser).
// If the backend is not reachable (or fails), the meal is still deleted directly in Firestore as before.
export const deleteMeal = async (meal) => {
  try {
    await apiRequest(`/meals/${meal.id}`, { method: "DELETE" });
  } catch (error) {
    if (meal.groupId || error instanceof ApiError && error.status > 0 && error.status < 500) throw error;
    await remove("meals", meal.id);
  }
  await recordActivity("meal_delete", meal.name || meal.id);
};

// Plannings
// Structure: { mealId, date, slot, category }

export const listPlannings = (uid) =>
  list("plannings", uid, "date");

export const addPlanning = async (uid, p, groupId = null) => {
  const { mealName, ...planning } = p;
  const created = groupId
    ? await apiRequest(`/groups/${encodeURIComponent(groupId)}/plannings`, {
      method: "POST",
      body: { mealId: p.mealId, date: p.date, slot: p.slot },
    })
    : await create("plannings", uid, { ...planning, category: normalizeMealCategory(p.category) });
  await recordActivity("plan_add", `${mealName || p.mealId} · ${p.date} · ${p.slot}`);
  return created;
};

export const deletePlanning = async (id, activityItem, groupId = null) => {
  const planningRef = groupId
    ? doc(db, "groups", groupId, "plannings", id)
    : doc(db, "plannings", id);
  const planning = await getDoc(planningRef);
  await deleteDoc(planningRef);
  if (planning.exists()) {
    const data = planning.data();
    await recordActivity("plan_remove", `${activityItem || data.mealId} · ${data.date} · ${data.slot}`);
  }
};

// Reviews
// Structure: { mealId, rating, comment }

export const listReviews = (uid) =>
  list("reviews", uid);

// Subscribe to reviews in real time (used for the average rating badge in the calendar).
export const subscribeReviews = (uid, onChange, onError = (error) => {
  console.error("Failed to load reviews:", error);
  onChange([]);
}) => {
  let entry = reviewSubscriptions.get(uid);
  if (firestoreReadsPaused()) {
    onChange([]);
    return () => {};
  }
  if (!entry) {
    entry = { subscribers: new Set(), unsubscribe: null, value: null };
    reviewSubscriptions.set(uid, entry);
    entry.unsubscribe = onSnapshot(query(collection(db, "reviews"), where("userId", "==", uid)), (snapshot) => {
      entry.value = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      entry.subscribers.forEach((subscriber) => subscriber.onChange(entry.value));
    }, (error) => {
      recordFirestoreUsageError(error);
      entry.subscribers.forEach((subscriber) => subscriber.onError(error));
    });
  }
  const subscriber = { onChange, onError };
  entry.subscribers.add(subscriber);
  if (entry.value) onChange(entry.value);
  return () => {
    entry.subscribers.delete(subscriber);
    if (!entry.subscribers.size) {
      entry.unsubscribe?.();
      reviewSubscriptions.delete(uid);
    }
  };
};

export const addReview = async (uid, r, mealName = r.mealId) => {
  const created = await create("reviews", uid, r);
  await recordActivity("review_add", `Meal review · ${mealName}`);
  return created;
};

export const updateReview = async (id, r, mealName = r.mealId) => {
  await update("reviews", id, r);
  await recordActivity("review_edit", `Meal review · ${mealName}`);
};
