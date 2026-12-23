// Shared grocery logic (TP5 - Shopping list), reused by the Calendar shopping dialog and the
// dedicated Shopping list page.

/** Deduplicates planned ingredients and totals their gram amounts across planned meals. */
export function collectGroceries(plannings, dates, mealsById) {
  const groceryMap = new Map();
  plannings
    .filter((planning) => dates.includes(planning.date))
    .forEach((planning) => {
      const meal = mealsById.get(planning.mealId);
      const ingredients = Array.isArray(meal?.ingredientDetails) && meal.ingredientDetails.length
        ? meal.ingredientDetails
        : Array.isArray(meal?.ingredients) ? meal.ingredients : [];
      ingredients.forEach((raw) => {
        const item = typeof raw === "string" ? { name: raw } : raw;
        const name = String(item?.name || "").trim();
        if (!name) return;
        const key = name.toLowerCase();
        if (!groceryMap.has(key)) groceryMap.set(key, { name, quantityGrams: 0, quantityComplete: true });
        const grocery = groceryMap.get(key);
        const quantity = Number(item?.quantityGrams);
        if (Number.isFinite(quantity) && quantity > 0) grocery.quantityGrams += quantity;
        else grocery.quantityComplete = false;
      });
    });
  return [...groceryMap.values()]
    .map((item) => ({ ...item, quantityGrams: Math.round(item.quantityGrams * 10) / 10 }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Store aisles used to group the shopping list, with the first matching keyword deciding.
    Anything unmatched lands in "Other". */
const GROUP_RULES = [
  { id: "produce", label: "Fruits & vegetables", keywords: ["salad", "lettuce", "tomato", "onion", "garlic", "carrot", "potato", "broccoli", "spinach",
    "courgette", "zucchini", "pepper", "leek", "mushroom", "fruit", "apple", "banana", "lemon", "orange", "berries", "basil", "parsley", "mint",
    "cucumber", "avocado", "celery", "peas", "green bean", "pumpkin"] },
  { id: "protein", label: "Meat, fish & eggs", keywords: ["chicken", "beef", "pork", "turkey", "lamb", "duck", "fish", "salmon", "tuna", "cod", "shrimp",
    "prawn", "egg", "tofu", "steak", "sausage", "bacon", "ham"] },
  { id: "dairy", label: "Dairy & cheese", keywords: ["cheese", "mozzarella", "feta", "parmesan", "yogurt", "yoghurt", "milk", "cream", "butter", "ricotta", "cheddar"] },
  { id: "pantry", label: "Pantry & dry goods", keywords: ["pasta", "rice", "flour", "sugar", "salt", "oil", "vinegar", "quinoa", "couscous", "lentil", "bean",
    "chickpea", "tofu", "noodle", "couscous", "bouillon", "stock", "baking", "yeast", "cereal", "oats", "honey", "syrup", "jam", "tomato Sauce", "tomato sauce",
    "passata", "concentrate", "bread", "bun", "tortilla", "cracker", "chocolate", "cocoa", "vanilla", "cookie"] },
  { id: "spices", label: "Spices & condiments", keywords: ["pepper Spice", "curry", "paprika", "cumin", "cinnamon", "thyme", "rosemary", "oregano", "chili",
    "mustard", "mayonnaise", "ketchup", "soy sauce", "harissa", "turmeric", "nutmeg", "ginger", "herb", "spice", "sauce", "dress", "oil"] },
];

const groupOf = (name) => {
  const lower = name.toLowerCase();
  return GROUP_RULES.find((group) => group.keywords.some((keyword) => lower.includes(keyword.toLowerCase()))) || null;
};

/** Groups the item list into aisles (TP5: "grouper les articles"). Items without a keyword match
    fall into a trailing "Other" group, so nothing is ever left out. */
export function groupGroceries(items) {
  const groups = items.reduce((acc, item) => {
    const group = groupOf(item.name);
    if (!group) return acc;
    if (!acc.has(group.id)) acc.set(group.id, { id: group.id, label: group.label, items: [] });
    acc.get(group.id).items.push(item);
    return acc;
  }, new Map());
  const others = items.filter((item) => !groupOf(item.name));
  if (others.length) groups.set("other", { id: "other", label: "Other", items: others });
  return [...groups.values()];
}

/** Servings options offered by the shopping list (TP5 requirement: 2, 4 or 6). */
export const SERVING_OPTIONS = [2, 4, 6];

/** Scales a stored 4-serving ingredient quantity for the selected serving count. */
export function quantityForServings(item, servings) {
  if (!item?.quantityComplete || !Number.isFinite(item.quantityGrams) || item.quantityGrams <= 0) return null;
  return Math.round(item.quantityGrams * (Number(servings) / 4) * 10) / 10;
}
