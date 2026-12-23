const NUTRIENT_FIELDS = {
  calories: "caloriesPer100g",
  proteinGrams: "proteinPer100g",
  carbohydratesGrams: "carbohydratesPer100g",
  fatsGrams: "fatsPer100g",
  fiberGrams: "fiberPer100g",
};

export function calculateMealNutrition(ingredients, ingredientById) {
  if (!ingredients.length) return Object.fromEntries(Object.keys(NUTRIENT_FIELDS).map((field) => [field, null]));

  return Object.fromEntries(Object.entries(NUTRIENT_FIELDS).map(([totalField, ingredientField]) => {
    let total = 0;
    for (const item of ingredients) {
      const quantity = Number(item.quantityGrams);
      const value = item[ingredientField] ?? ingredientById.get(item.ingredientId)?.[ingredientField];
      if (!Number.isFinite(quantity) || quantity <= 0 || value == null || !Number.isFinite(Number(value)) || Number(value) < 0) {
        return [totalField, null];
      }
      total += Number(value) * quantity / 100;
    }
    return [totalField, Math.round(total * 10) / 10];
  }));
}
