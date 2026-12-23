import { Router } from "express";
import admin from "firebase-admin";
import fs from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { requireAdmin, requireAuth } from "../middleware/authMiddleware.js";
import { asyncHandler, HttpError } from "../utils/httpError.js";
import { adminAuth, db } from "../config/firebaseAdmin.js";
import { leaveGroup } from "../services/groupService.js";
import { deleteImageByUrl } from "../services/cloudinaryService.js";

const router = Router();
const BOOTSTRAP_ADMIN_EMAIL = "adminmyweeklymeals@gmail.com";
const ROLES = new Set(["user", "admin"]);
const USER_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const MEAL_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

const bundledCaloriesPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../data-open-food-calories.json",
);

const normalizeSearchText = (value) => String(value || "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase();

function searchBundledCalories(query) {
  const normalizedQuery = normalizeSearchText(query);
  const database = JSON.parse(fs.readFileSync(bundledCaloriesPath, "utf8"));
  return database
    .filter((item) => {
      const fr = normalizeSearchText(item.name?.fr);
      const en = normalizeSearchText(item.name?.en);
      return fr.includes(normalizedQuery) || en.includes(normalizedQuery);
    })
    .sort((left, right) => {
      const leftName = normalizeSearchText(left.name?.fr || left.name?.en);
      const rightName = normalizeSearchText(right.name?.fr || right.name?.en);
      const leftExact = leftName === normalizedQuery ? 0 : 1;
      const rightExact = rightName === normalizedQuery ? 0 : 1;
      return leftExact - rightExact || leftName.localeCompare(rightName);
    })
    .slice(0, 10)
    .map((item) => ({
      code: item.id,
      name: item.name?.en || item.name?.fr || "",
      frenchName: item.name?.fr || "",
      brands: "",
      quantity: item.weight_per_unit ? `${item.weight_per_unit} g` : "",
      servingSize: item.weight_per_unit ? `${item.weight_per_unit} g` : "",
      imageUrl: "",
      ingredientsText: item.name?.fr || item.name?.en || "",
      allergenTags: [],
      labelTags: [],
      categoryTags: [item.category],
      ecoscore: "",
      novaGroup: "",
      nutritionPer100g: {
        calories: item.kcal_per_100g ?? null,
        protein: item.protein_g ?? null,
        carbohydrates: item.carbs_g ?? null,
        fats: item.fat_g ?? null,
        fiber: item.fiber_g ?? null,
      },
      source: "bundled calorie database",
      dataSource: item.source || "bundled calorie database",
      confidence: item.confidence || "unknown",
      emoji: item.emoji || "",
    }));
}

const finiteNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

router.use(requireAuth, requireAdmin);

router.get("/openfood/search", asyncHandler(async (req, res) => {
  const query = String(req.query.q || "").trim().slice(0, 100);
  if (query.length < 2) throw new HttpError(400, "Enter at least 2 characters to search Open Food Facts.");
  const params = new URLSearchParams({
    page_size: "10",
    search_terms: query,
    fields: "code,product_name,brands,quantity,serving_size,image_url,image_small_url,ingredients_text,allergens_tags,labels_tags,categories_tags,nutriments,ecoscore_grade,nova_group",
  });
  let response;
  try {
    response = await fetch(`https://world.openfoodfacts.org/api/v2/search?${params}`, {
      headers: {
        Accept: "application/json",
        "User-Agent": "MyWeeklyMeals/1.0 (ingredient nutrition importer)",
      },
    });
  } catch {
    response = null;
  }
  let products = [];
  if (response?.ok) {
    const payload = await response.json();
    products = (Array.isArray(payload.products) ? payload.products : [])
      .filter((product) => product?.product_name)
      .map((product) => ({
        code: product.code || "",
        name: product.product_name,
        brands: product.brands || "",
        quantity: product.quantity || "",
        servingSize: product.serving_size || "",
        imageUrl: product.image_url || product.image_small_url || "",
        ingredientsText: product.ingredients_text || "",
        allergenTags: Array.isArray(product.allergens_tags) ? product.allergens_tags : [],
        labelTags: Array.isArray(product.labels_tags) ? product.labels_tags : [],
        categoryTags: Array.isArray(product.categories_tags) ? product.categories_tags : [],
        ecoscore: product.ecoscore_grade || "",
        novaGroup: product.nova_group != null ? String(product.nova_group) : "",
        nutritionPer100g: {
          calories: finiteNumber(product.nutriments?.["energy-kcal_100g"] ?? product.nutriments?.energy_100g),
          protein: finiteNumber(product.nutriments?.proteins_100g),
          carbohydrates: finiteNumber(product.nutriments?.carbohydrates_100g),
          fats: finiteNumber(product.nutriments?.fat_100g),
          fiber: finiteNumber(product.nutriments?.fiber_100g),
        },
        source: "Open Food Facts",
      }));
  }
  if (!products.length) products = searchBundledCalories(query);
  res.json({ products, source: response?.ok && products.length ? "open-food-facts" : "bundled-calorie-database" });
}));

const isBootstrapAdmin = (email) => String(email || "").toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;

// Lists accounts from Firebase Authentication (the source of truth for email verification).
// Unverified accounts are never returned, so they cannot appear in the admin dashboard.
router.get("/users", asyncHandler(async (_req, res) => {
  const [profilesSnapshot] = await Promise.all([db.collection("users").get()]);
  const profiles = new Map(profilesSnapshot.docs.map((item) => [item.id, item.data()]));

  const authUsers = [];
  let pageToken;
  do {
    const page = await adminAuth.listUsers(1000, pageToken);
    authUsers.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken);

  const users = authUsers
    .filter((user) => user.emailVerified === true)
    .map((user) => {
      const profile = profiles.get(user.uid) || {};
      const email = user.email || profile.email || "";
      return {
        id: user.uid,
        name: profile.displayName || user.displayName || email || "Unnamed account",
        email,
        role: isBootstrapAdmin(email) || profile.role === "admin" ? "admin" : "user",
        emailVerified: true,
        createdAt: user.metadata?.creationTime || null,
      };
    });
  res.json({ users });
}));

router.patch("/users/:uid/role", asyncHandler(async (req, res) => {
  const { uid } = req.params;
  const role = req.body?.role;
  if (!USER_ID_PATTERN.test(uid) || !ROLES.has(role)) {
    throw new HttpError(400, "A valid user and role are required.");
  }
  if (uid === req.user.uid && role !== "admin") {
    throw new HttpError(400, "You cannot remove your own administrator access.");
  }
  const target = await adminAuth.getUser(uid);
  if (isBootstrapAdmin(target.email) && role !== "admin") {
    throw new HttpError(400, "The primary administrator cannot be demoted.");
  }
  await db.collection("users").doc(uid).set({ role, updatedAt: new Date() }, { merge: true });
  res.json({ uid, role });
}));

async function deleteMatchingDocuments(collectionName, field, value, beforeDelete = null) {
  const collection = db.collection(collectionName);
  while (true) {
    const snapshot = await collection.where(field, "==", value).limit(400).get();
    if (snapshot.empty) return;
    if (beforeDelete) {
      for (const item of snapshot.docs) await beforeDelete(item.data());
    }
    const batch = db.batch();
    snapshot.docs.forEach((item) => batch.delete(item.ref));
    await batch.commit();
  }
}

router.delete("/users/:uid", asyncHandler(async (req, res) => {
  const { uid } = req.params;
  if (!USER_ID_PATTERN.test(uid)) throw new HttpError(400, "A valid user is required.");
  if (uid === req.user.uid) throw new HttpError(400, "You cannot delete your own account here.");
  const target = await adminAuth.getUser(uid);
  if (isBootstrapAdmin(target.email)) {
    throw new HttpError(400, "The primary administrator cannot be removed.");
  }

  await leaveGroup(uid);
  for (const collectionName of ["meals", "plannings", "reviews", "calendarShares"]) {
    if (collectionName === "meals") {
      await deleteMatchingDocuments(collectionName, "userId", uid, (meal) => deleteImageByUrl(meal.imageUrl));
    } else {
      await deleteMatchingDocuments(collectionName, "userId", uid);
    }
    if (collectionName === "calendarShares") {
      await deleteMatchingDocuments(collectionName, "ownerUid", uid);
    }
  }
  await db.collection("users").doc(uid).delete();
  await adminAuth.deleteUser(uid);
  res.json({ deleted: true, uid });
}));

router.delete("/meals/:id", asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!MEAL_ID_PATTERN.test(id)) throw new HttpError(400, "A valid meal id is required.");
  const mealRef = db.collection("meals").doc(id);
  const mealSnapshot = await mealRef.get();
  if (!mealSnapshot.exists) throw new HttpError(404, "Meal not found.");
  const meal = mealSnapshot.data();

  const planningCollections = [
    db.collection("plannings").where("mealId", "==", id),
    db.collection("reviews").where("mealId", "==", id),
  ];
  if (meal.groupId) {
    planningCollections.push(
      db.collection("groups").doc(meal.groupId).collection("plannings").where("mealId", "==", id),
    );
  }
  for (const planningQuery of planningCollections) {
    const snapshot = await planningQuery.get();
    for (let offset = 0; offset < snapshot.docs.length; offset += 450) {
      const batch = db.batch();
      snapshot.docs.slice(offset, offset + 450).forEach((item) => batch.delete(item.ref));
      await batch.commit();
    }
  }
  await mealRef.delete();
  let imageDeleted = false;
  try { imageDeleted = await deleteImageByUrl(meal.imageUrl); }
  catch (error) { console.error("Cloudinary cleanup failed:", error.message); }
  res.json({ deleted: true, imageDeleted });
}));

// Pages through a collection and applies `updatesFor(doc)` (an object of field updates) to each document.
async function updateCollectionDocuments(name, updatesFor) {
  const collection = db.collection(name);
  let lastDocument = null;
  let changed = 0;
  while (true) {
    let page = collection.orderBy(admin.firestore.FieldPath.documentId()).limit(400);
    if (lastDocument) page = page.startAfter(lastDocument);
    const snapshot = await page.get();
    if (snapshot.empty) return changed;

    const batch = db.batch();
    let writes = 0;
    snapshot.docs.forEach((item) => {
      const updates = updatesFor(item.data());
      if (Object.keys(updates).length) {
        batch.update(item.ref, updates);
        changed += 1;
        writes += 1;
      }
    });
    if (writes) await batch.commit();
    lastDocument = snapshot.docs[snapshot.docs.length - 1];
  }
}

const DELETE = () => admin.firestore.FieldValue.delete();
// Old single-value nutrition fields are removed; the current per-100-g reference values are retained.
const INGREDIENT_LEGACY_FIELDS = ["quantity", "unit", "calories"];
const MEAL_LEGACY_NUTRITION_FIELDS = ["proteins", "carbohydrates", "fats"];

function stripLegacyIngredient(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return item;
  const { quantity, unit, calories, ...safe } = item;
  return safe;
}

function hasLegacyIngredientFields(item) {
  return item && typeof item === "object" && !Array.isArray(item)
    && INGREDIENT_LEGACY_FIELDS.some((field) => field in item);
}

// One-time, idempotent migration. It never deletes meals or users; it only removes obsolete fields.
// - Meals: old macro fields and old ingredient quantity/calorie keys are removed.
// - Ingredient library: old quantity, unit, and single-value calorie fields are removed.
router.post("/data/remove-ingredient-calories-quantities", asyncHandler(async (_req, res) => {
  const clearedMeals = await updateCollectionDocuments("meals", (meal) => {
    const update = {};
    ["ingredientDetails", "ingredients"].forEach((key) => {
      const items = meal[key];
      if (Array.isArray(items) && items.some(hasLegacyIngredientFields)) {
        update[key] = items.map(stripLegacyIngredient);
      }
    });
    if (meal.caloriesSource === "estimated") {
      update.calories = DELETE();
    }
    MEAL_LEGACY_NUTRITION_FIELDS.forEach((key) => {
      if (key in meal) update[key] = DELETE();
    });
    if ("caloriesSource" in meal) update.caloriesSource = DELETE();
    if ("nutrition" in meal) update.nutrition = DELETE();
    if ("nutritionalValues" in meal) update.nutritionalValues = DELETE();
    return update;
  });

  const clearedIngredients = await updateCollectionDocuments("ingredients", (ingredient) => {
    const update = {};
    [...INGREDIENT_LEGACY_FIELDS, "nutrition", "nutritionalValues"].forEach((key) => {
      if (key in ingredient) update[key] = DELETE();
    });
    return update;
  });
  res.json({ clearedMeals, clearedIngredients });
}));

export default router;
