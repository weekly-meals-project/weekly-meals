export function getMealDietaryConflicts(meal, memberPreferences) {
  const requiredTags = new Set();
  const blockedAllergens = new Set();
  for (const preferences of memberPreferences) {
    (Array.isArray(preferences?.tagIds) ? preferences.tagIds : []).forEach((id) => requiredTags.add(id));
    (Array.isArray(preferences?.allergenIds) ? preferences.allergenIds : []).forEach((id) => blockedAllergens.add(id));
  }

  const mealTags = Array.isArray(meal.tagIds) ? meal.tagIds : [];
  const mealAllergens = new Set([
    ...(Array.isArray(meal.allergenIds) ? meal.allergenIds : []),
    ...(Array.isArray(meal.ingredientDetails)
      ? meal.ingredientDetails.flatMap((ingredient) => Array.isArray(ingredient?.allergenIds) ? ingredient.allergenIds : [])
      : []),
  ]);
  return {
    missingTagIds: [...requiredTags].filter((id) => !mealTags.includes(id)),
    blockedAllergenIds: [...mealAllergens].filter((id) => blockedAllergens.has(id)),
  };
}
