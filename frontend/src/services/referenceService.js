// Shared reference lists created by the admin. Verified users can read them.
import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase";
import { getOpenFoodCaloriesEntries } from "./openFoodCaloriesService";

const byName = (a, b) => String(a.name || "").localeCompare(String(b.name || ""));
let mealReferencesPromise = null;
let mealReferencesExpiresAt = 0;
const MEAL_REFERENCES_TTL_MS = 5 * 60 * 1000;

async function readList(name) {
  const snapshot = await getDocs(collection(db, name));
  return snapshot.docs
    .map((item) => ({ id: item.id, name: item.data().name || "", description: item.data().description || "" }))
    .filter((item) => item.name)
    .sort(byName);
}

export async function listMealReferences() {
  const now = Date.now();
  if (mealReferencesPromise && now < mealReferencesExpiresAt) return mealReferencesPromise;

  mealReferencesPromise = Promise.all([
    readList("tags"),
    readList("allergens"),
    getDocs(collection(db, "ingredients")),
  ]).then(([tags, allergens, ingredientsSnapshot]) => {
  const firebaseIngredients = ingredientsSnapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .filter((item) => typeof item.name === "string" && item.name.trim() && !item.submittedBy)
    .sort(byName);
  const ingredientsById = new Map(firebaseIngredients.map((item) => [item.id, item]));
  getOpenFoodCaloriesEntries().forEach((item) => {
    if (!ingredientsById.has(item.id)) ingredientsById.set(item.id, item);
  });
  const ingredients = [...ingredientsById.values()].sort(byName);
  return { tags, allergens, ingredients };
  }).catch((error) => {
    mealReferencesPromise = null;
    throw error;
  });
  mealReferencesExpiresAt = now + MEAL_REFERENCES_TTL_MS;
  return mealReferencesPromise;
}
