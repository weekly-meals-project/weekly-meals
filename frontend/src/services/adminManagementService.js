import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  deleteField,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { auth, db, firebaseConfigError } from "../firebase";
import { CATEGORIES, MEAL_CATEGORIES, normalizeMealCategory } from "../data/mealCategories";
import { relationNames } from "./adminDataUtils";
import { apiRequest } from "./apiClient";
import { getOpenFoodCaloriesEntries } from "./openFoodCaloriesService";

const COLLECTIONS = ["meals", "categories", "ingredients", "tags", "allergens"];
const NUTRIENTS = ["calories", "proteinGrams", "carbohydratesGrams", "fatsGrams", "fiberGrams"];
const LEGACY_MEAL_NUTRITION_FIELDS = ["proteins", "carbohydrates", "fats", "nutrition", "nutritionalValues"];
const LEGACY_INGREDIENT_FIELDS = ["quantity", "unit", "calories"];
const INGREDIENT_NUTRIENTS = { caloriesPer100g: 1000, proteinPer100g: 100, carbohydratesPer100g: 100, fatsPer100g: 100, fiberPer100g: 100 };
const INGREDIENT_NUTRIENT_LABELS = {
  caloriesPer100g: "Calories",
  proteinPer100g: "Protein",
  carbohydratesPer100g: "Carbohydrates",
  fatsPer100g: "Fat",
  fiberPer100g: "Fiber",
};

let managementDataPromise = null;
let managementDataExpiresAt = 0;
let categoryReferencesEnsured = false;
const MANAGEMENT_DATA_TTL_MS = 60 * 1000;

export function invalidateAdminManagementCache() {
  managementDataPromise = null;
  managementDataExpiresAt = 0;
}

async function ensureMealCategoryReferences() {
  const snapshot = await getDocs(collection(db, "categories"));
  const claimed = new Set();

  for (const category of MEAL_CATEGORIES) {
    const aliases = new Set([category.id, category.name.toLowerCase(), ...category.aliases]);
    const match = snapshot.docs.find((item) => {
      if (claimed.has(item.id)) return false;
      const data = item.data();
      return data.mealCategoryKey === category.id
        || aliases.has(item.id.toLowerCase())
        || aliases.has(String(data.name || "").trim().toLowerCase());
    });

    if (!match) {
      await setDoc(doc(db, "categories", category.id), {
        name: category.name,
        group: "Meals",
        mealCategoryKey: category.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }, { merge: true });
      continue;
    }

    claimed.add(match.id);
    const current = match.data();
    const currentName = String(current.name || "").trim().toLowerCase();
    const isLegacyName = category.aliases.includes(currentName) || currentName === category.id;
    const updates = {};
    if (current.mealCategoryKey !== category.id) updates.mealCategoryKey = category.id;
    if (!current.name || isLegacyName) updates.name = category.name;
    if (!current.group) updates.group = "Meals";
    if (Object.keys(updates).length) {
      updates.updatedAt = serverTimestamp();
      await updateDoc(doc(db, "categories", match.id), updates);
    }
  }
}

function isoDate(value) {
  if (!value) return "";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

function normalizeMeal(id, data) {
  const mealData = Object.fromEntries(
    Object.entries(data).filter(([key]) => !LEGACY_MEAL_NUTRITION_FIELDS.includes(key)),
  );
  const storedIngredients = Array.isArray(data.ingredients) ? data.ingredients : [];
  const ingredientDetails = Array.isArray(data.ingredientDetails) ? data.ingredientDetails : [];
  const ingredients = ingredientDetails.length
    ? ingredientDetails.map((ingredient) => ({
      id: ingredient.ingredientId || ingredient.id || `legacy:${ingredient.name || ""}`,
      isReference: Boolean(ingredient.ingredientId || ingredient.id),
      name: ingredient.name || "",
      allergenIds: Array.isArray(ingredient.allergenIds) ? ingredient.allergenIds : [],
      quantityGrams: ingredient.quantityGrams == null ? "" : String(ingredient.quantityGrams),
    }))
    : storedIngredients.map((ingredient) => {
      const name = typeof ingredient === "string" ? ingredient : ingredient.name || "";
      return {
        id: ingredient.id || `legacy:${name}`,
        isReference: typeof ingredient !== "string" && Boolean(ingredient.ingredientId || ingredient.id),
        name,
        quantityGrams: typeof ingredient === "string" || ingredient.quantityGrams == null ? "" : String(ingredient.quantityGrams),
      };
    });

  return {
    ...mealData,
    id,
    image: data.image || data.imageUrl || "",
    ingredients,
  };
}

async function listCollection(name) {
  const snapshot = await getDocs(collection(db, name));
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
}

export async function getAdminManagementData() {
  const now = Date.now();
  if (managementDataPromise && now < managementDataExpiresAt) return managementDataPromise;
  managementDataPromise = loadAdminManagementData();
  managementDataExpiresAt = now + MANAGEMENT_DATA_TTL_MS;
  try {
    return await managementDataPromise;
  } catch (error) {
    managementDataPromise = null;
    throw error;
  }
}

async function loadAdminManagementData() {
  if (!db) throw new Error(firebaseConfigError || "Firestore is not configured.");

  if (!categoryReferencesEnsured) {
    await ensureMealCategoryReferences();
    categoryReferencesEnsured = true;
  }
  const values = await Promise.all(COLLECTIONS.map((name) => listCollection(name)));
  const records = Object.fromEntries(COLLECTIONS.map((name, index) => [name, values[index]]));
  const adminUid = auth?.currentUser?.uid;
  if (adminUid) {
    const unpublishedMeals = records.meals.filter((meal) => meal.userId === adminUid && meal.isShared !== true);
    await Promise.all(unpublishedMeals.map((meal) => updateDoc(doc(db, "meals", meal.id), {
      isShared: true,
      updatedAt: serverTimestamp(),
    })));
    const unpublishedIds = new Set(unpublishedMeals.map((meal) => meal.id));
    records.meals = records.meals.map((meal) => unpublishedIds.has(meal.id) ? { ...meal, isShared: true } : meal);
  }
  const categoryNames = new Map(records.categories.map((category) => [category.id, category.name]));
  const categoryKeys = new Map(records.categories.map((category) => [category.mealCategoryKey, category.name]));
  const tagReferences = records.tags;
  const allergenReferences = records.allergens;

  records.ingredients = records.ingredients.map((ingredient) => {
    const record = { ...ingredient };
    delete record.categoryId;
    delete record.categoryName;
    delete record.status;
    delete record.submittedBy;
    LEGACY_INGREDIENT_FIELDS.forEach((field) => delete record[field]);
    return {
      ...record,
      tags: relationNames(ingredient.tags, ingredient.tagIds, tagReferences),
      allergens: relationNames(ingredient.allergens, ingredient.allergenIds, allergenReferences),
    };
  });
  const ingredientById = new Map(records.ingredients.map((ingredient) => [ingredient.id, ingredient]));
  getOpenFoodCaloriesEntries().forEach((ingredient) => {
    if (!ingredientById.has(ingredient.id)) ingredientById.set(ingredient.id, ingredient);
  });
  records.ingredients = [...ingredientById.values()].sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
  records.meals = records.meals.map((meal) => {
    const normalized = normalizeMeal(meal.id, meal);
    const categoryValue = normalized.category || normalized.categoryName || "";
    const rawCategory = categoryValue || normalized.categoryId || "";
    const categoryKey = normalizeMealCategory(rawCategory);
    const allergenIds = [...new Set([
      ...(Array.isArray(normalized.allergenIds) ? normalized.allergenIds : []),
      ...normalized.ingredients.flatMap((ingredient) => Array.isArray(ingredient.allergenIds) ? ingredient.allergenIds : []),
    ])];
    return {
      ...normalized,
      category: CATEGORIES.includes(categoryKey)
        ? categoryKey
        : categoryNames.get(categoryValue) || categoryNames.get(normalized.categoryId) || categoryKeys.get(categoryKey) || rawCategory,
      tags: relationNames(normalized.tags || normalized.tagNames, normalized.tagIds, tagReferences),
      allergens: relationNames(normalized.allergens || normalized.allergenNames, allergenIds, allergenReferences),
    };
  });

  const categoryOptions = records.categories.map((category) => ({ ...category, isReference: true }));
  const knownCategories = new Set(categoryOptions.map((category) => String(category.name || "").toLowerCase()));
  records.meals.forEach((meal) => {
    const name = String(meal.category || "");
    if (name && !CATEGORIES.includes(normalizeMealCategory(name)) && !knownCategories.has(name.toLowerCase())) {
      knownCategories.add(name.toLowerCase());
      categoryOptions.push({ id: `legacy:${name}`, name, isReference: false });
    }
  });
  const ingredientOptions = records.ingredients.map((ingredient) => ({ ...ingredient, isReference: true }));
  const knownIngredients = new Set(ingredientOptions.map((ingredient) => String(ingredient.name || "").toLowerCase()));
  records.meals.forEach((meal) => {
    meal.ingredients.forEach((ingredient) => {
      const name = ingredient.name.trim();
      if (name && !knownIngredients.has(name.toLowerCase())) {
        knownIngredients.add(name.toLowerCase());
        ingredientOptions.push({ id: ingredient.id, name, isReference: ingredient.isReference });
      }
    });
  });
  const tagOptions = records.tags.map((tag) => ({ ...tag, isReference: true }));
  const knownTags = new Set(tagOptions.map((tag) => String(tag.name || "").toLowerCase()));
  const allergenOptions = records.allergens.map((allergen) => ({ ...allergen, isReference: true }));
  const knownAllergens = new Set(allergenOptions.map((allergen) => String(allergen.name || "").toLowerCase()));
  records.meals.forEach((meal) => {
    meal.tags.forEach((name) => {
      if (name && !knownTags.has(name.toLowerCase())) {
        knownTags.add(name.toLowerCase());
        tagOptions.push({ id: `legacy:${name}`, name, isReference: false });
      }
    });
    meal.allergens.forEach((name) => {
      if (name && !knownAllergens.has(name.toLowerCase())) {
        knownAllergens.add(name.toLowerCase());
        allergenOptions.push({ id: `legacy:${name}`, name, isReference: false });
      }
    });
  });

  return {
    entities: {
      meals: records.meals,
      categories: records.categories,
      ingredients: records.ingredients,
      tags: tagOptions,
      allergens: allergenOptions,
    },
    lookups: {
      categories: categoryOptions,
      ingredients: ingredientOptions,
      tags: tagOptions,
      allergens: allergenOptions,
      categoryReferences: records.categories,
    },
  };
}

export async function getAdminUsers() {
  try {
    const users = (await apiRequest("/admin/users")).users;
    return {
      users: users.map((user) => ({
        ...user,
        role: user.role === "admin" ? "Admin" : "Member",
        createdAt: isoDate(user.createdAt),
      })),
      isFallback: false,
    };
  } catch (apiError) {
    if (!db) throw apiError;
    try {
      const profiles = await listCollection("users");
      return {
        users: profiles
          .filter((profile) => profile.emailVerified === true)
          .map((profile) => ({
            id: profile.id,
            name: profile.displayName || profile.email || "Unnamed account",
            email: profile.email || "",
            role: profile.email?.toLowerCase() === "adminmyweeklymeals@gmail.com" || profile.role === "admin" ? "Admin" : "Member",
            createdAt: isoDate(profile.createdAt),
          })),
        isFallback: true,
      };
    } catch (firestoreError) {
      throw new Error(`${apiError.message || "Firebase Authentication user lookup failed."} Firestore profile lookup also failed: ${firestoreError.message || "Unknown error."}`);
    }
  }
}

export async function refreshBundledIngredients() {
  if (!db) throw new Error(firebaseConfigError || "Firestore is not configured.");
  const snapshot = await getDocs(collection(db, "ingredients"));
  const existingByName = new Map(snapshot.docs.map((item) => [
    String(item.data().name || "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(),
    item,
  ]));
  const entries = getOpenFoodCaloriesEntries();
  let updated = 0;
  let created = 0;

  for (let offset = 0; offset < entries.length; offset += 400) {
    const batch = writeBatch(db);
    for (const entry of entries.slice(offset, offset + 400)) {
      const key = String(entry.name || "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      const existing = existingByName.get(key);
      const ref = existing ? existing.ref : doc(collection(db, "ingredients"));
      const data = {
        name: entry.name,
        frenchName: entry.frenchName,
        englishName: entry.englishName,
        group: entry.group,
        category: entry.category,
        type: entry.type,
        state: entry.state,
        weightPerUnit: entry.weightPerUnit,
        caloriesPer100g: entry.caloriesPer100g,
        proteinPer100g: entry.proteinPer100g,
        carbohydratesPer100g: entry.carbohydratesPer100g,
        fatsPer100g: entry.fatsPer100g,
        fiberPer100g: entry.fiberPer100g,
        emoji: entry.emoji,
        source: entry.source,
        confidence: entry.confidence,
        openFoodCaloriesId: entry.id,
        updatedAt: serverTimestamp(),
      };
      if (existing) {
        batch.update(ref, data);
        updated += 1;
      } else {
        batch.set(ref, { ...data, createdAt: serverTimestamp() });
        created += 1;
      }
    }
    await batch.commit();
  }
  invalidateAdminManagementCache();
  return { total: entries.length, updated, created };
}

export async function saveAdminEntity(entity, record, adminUid) {
  if (!db) throw new Error(firebaseConfigError || "Firestore is not configured.");

  const { id, image, emoji, ...fields } = record;
  const data = entity === "ingredients"
    ? { updatedAt: serverTimestamp() }
    : { ...fields, updatedAt: serverTimestamp() };
  if (entity === "ingredients") {
    if (!record.name?.trim()) throw new Error("Ingredient name is required.");
    data.name = record.name.trim();
    data.group = String(record.group || "Other").trim();
    if (data.group.length > 60) throw new Error("Ingredient group must be 60 characters or fewer.");
    data.description = String(record.description || "").trim();
    if (record.openFoodFacts) data.openFoodFacts = record.openFoodFacts;
    else if (id) data.openFoodFacts = deleteField();
    data.tagIds = Array.isArray(record.tagIds) ? [...new Set(record.tagIds)] : [];
    data.allergenIds = Array.isArray(record.allergenIds) ? record.allergenIds : [];
    Object.entries(INGREDIENT_NUTRIENTS).forEach(([field, max]) => {
      const value = record[field];
      if (value == null || value === "") {
        if (id) data[field] = deleteField();
      } else {
        const nutrient = Number(value);
        if (!Number.isFinite(nutrient) || nutrient < 0 || nutrient > max) {
          throw new Error(`${INGREDIENT_NUTRIENT_LABELS[field]} per 100 g must be between 0 and ${max}.`);
        }
        data[field] = nutrient;
      }
    });
    if (id) {
      LEGACY_INGREDIENT_FIELDS.forEach((field) => { data[field] = deleteField(); });
      data.categoryId = deleteField();
      data.categoryName = deleteField();
      data.status = deleteField();
      data.submittedBy = deleteField();
    }
  }
  if (entity === "meals") {
    const ingredientDetails = (record.ingredients || []).map((ingredient) => ({
      ingredientId: ingredient.isReference === false ? null : ingredient.id,
      name: ingredient.name,
      allergenIds: Array.isArray(ingredient.allergenIds) ? ingredient.allergenIds : [],
      quantityGrams: Number(ingredient.quantityGrams),
    }));
    data.imageUrl = image || record.imageUrl || "";
    if (record.categoryId) data.categoryId = record.categoryId;
    else delete data.categoryId;
    data.ingredients = ingredientDetails.map((ingredient) => ingredient.name);
    data.ingredientDetails = ingredientDetails;
    data.userId = record.userId || adminUid;
    data.isShared = record.isShared === true || !record.userId || record.userId === adminUid;
    NUTRIENTS.forEach((key) => {
      if (data[key] !== "" && data[key] != null) data[key] = Number(data[key]);
      else if (id) data[key] = deleteField();
      else delete data[key];
    });
    if (id) {
      LEGACY_MEAL_NUTRITION_FIELDS.forEach((field) => { data[field] = deleteField(); });
    }
  }
  delete data.id;
  delete data.image;
  delete data.emoji;

  if (id) {
    await updateDoc(doc(db, entity, id), data);
    const normalized = entity === "ingredients"
      ? Object.fromEntries(Object.keys(INGREDIENT_NUTRIENTS).map((field) => [
          field,
          typeof data[field] === "number" ? data[field] : null,
        ]))
      : {};
    invalidateAdminManagementCache();
    return { ...record, ...normalized, id, ...(entity === "meals" ? { isShared: data.isShared } : {}), image: data.imageUrl || image || "" };
  }

  data.createdAt = serverTimestamp();
  const created = await addDoc(collection(db, entity), data);
  const normalized = entity === "ingredients"
    ? Object.fromEntries(Object.keys(INGREDIENT_NUTRIENTS).map((field) => [
        field,
        typeof data[field] === "number" ? data[field] : null,
      ]))
    : {};
  invalidateAdminManagementCache();
  return { ...record, ...normalized, id: created.id, ...(entity === "meals" ? { isShared: data.isShared } : {}), image: data.imageUrl || image || "" };
}

export async function deleteAdminEntity(entity, id) {
  if (!db) throw new Error(firebaseConfigError || "Firestore is not configured.");
  if (entity === "meals") {
    await apiRequest(`/admin/meals/${encodeURIComponent(id)}`, { method: "DELETE" });
  } else {
    await deleteDoc(doc(db, entity, id));
  }
  invalidateAdminManagementCache();
}

export async function setManagedUserRole(uid, role) {
  try {
    return await apiRequest(`/admin/users/${encodeURIComponent(uid)}/role`, { method: "PATCH", body: { role } });
  } catch (apiError) {
    if (!db || !["admin", "user"].includes(role)) throw apiError;
    const userRef = doc(db, "users", uid);
    const userSnapshot = await getDoc(userRef);
    if (!userSnapshot.exists()) throw new Error("The user's Firestore profile was not found.");
    if (uid === auth?.currentUser?.uid && role !== "admin") {
      throw new Error("You cannot remove your own administrator access.");
    }
    if (userSnapshot.data().email?.toLowerCase() === "adminmyweeklymeals@gmail.com" && role !== "admin") {
      throw new Error("The primary administrator cannot be demoted.");
    }
    await updateDoc(userRef, { role, updatedAt: serverTimestamp() });
    return { uid, role };
  }
}

export async function removeManagedUser(uid) {
  return apiRequest(`/admin/users/${encodeURIComponent(uid)}`, { method: "DELETE" });
}

export async function removeLegacyNutritionData() {
  return apiRequest("/admin/data/remove-ingredient-calories-quantities", { method: "POST" });
}
