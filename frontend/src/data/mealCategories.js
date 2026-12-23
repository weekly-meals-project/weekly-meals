export const MEAL_CATEGORIES = [
  { id: "starter", name: "Starter", aliases: ["entree", "entrée"] },
  { id: "main", name: "Main", aliases: ["plat", "main course"] },
  { id: "dessert", name: "Dessert", aliases: [] },
];

export const CATEGORIES = MEAL_CATEGORIES.map((category) => category.id);

const CATEGORY_ALIASES = new Map(
  MEAL_CATEGORIES.flatMap((category) => [
    [category.id, category.id],
    [category.name.toLowerCase(), category.id],
    ...category.aliases.map((alias) => [alias, category.id]),
  ]),
);

export function normalizeMealCategory(value) {
  const category = String(value || "").trim().toLowerCase();
  return CATEGORY_ALIASES.get(category) || category;
}

export function mealCategoryLabel(value) {
  const id = normalizeMealCategory(value);
  return MEAL_CATEGORIES.find((category) => category.id === id)?.name || String(value || "");
}
