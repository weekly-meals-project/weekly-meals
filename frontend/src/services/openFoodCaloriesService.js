import database from "../data/open-food-calories.json";

const normalize = (value) => String(value || "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g)
  .toLowerCase()
  .trim();

const entries = database.map((item) => ({
  id: `ofc:${item.id}`,
  name: item.name?.en || item.name?.fr || "",
  frenchName: item.name?.fr || "",
  englishName: item.name?.en || "",
  group: item.category?.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()) || "Other",
  category: item.category || "uncategorized",
  type: item.type || "solid",
  state: item.state || null,
  weightPerUnit: item.weight_per_unit ?? null,
  caloriesPer100g: item.kcal_per_100g ?? null,
  proteinPer100g: item.protein_g ?? null,
  carbohydratesPer100g: item.carbs_g ?? null,
  fatsPer100g: item.fat_g ?? null,
  fiberPer100g: item.fiber_g ?? null,
  sugarsPer100g: item.sugars_g ?? null,
  saturatedFatPer100g: item.saturated_fat_g ?? null,
  saltPer100g: item.salt_g ?? null,
  alcoholPer100g: item.alcohol_g ?? null,
  emoji: item.emoji || "",
  source: item.source || "",
  confidence: item.confidence || "unknown",
  allergens: [],
  allergenIds: [],
  bundled: true,
}));

export function searchOpenFoodCalories(query, limit = 12) {
  const term = normalize(query);
  if (!term) return entries.slice(0, limit);
  return entries
    .map((item) => {
      const fr = normalize(item.frenchName);
      const en = normalize(item.englishName);
      let score = 0;
      if (fr === term || en === term) score = 100;
      else if (fr.startsWith(term) || en.startsWith(term)) score = 80;
      else if (fr.includes(term) || en.includes(term)) score = 60;
      return { item, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name))
    .slice(0, limit)
    .map(({ item }) => item);
}

export function getOpenFoodCaloriesEntries() {
  return entries;
}
