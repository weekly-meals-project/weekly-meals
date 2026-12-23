import assert from "node:assert/strict";
import test from "node:test";
import { getMealDietaryConflicts } from "../src/utils/groupDietaryRules.js";

test("requires every tag selected by any group member", () => {
  const result = getMealDietaryConflicts(
    { tagIds: ["vegan", "gluten-free"] },
    [{ tagIds: ["vegan"] }, { tagIds: ["gluten-free"] }],
  );
  assert.deepEqual(result, { missingTagIds: [], blockedAllergenIds: [] });
});

test("reports a missing required tag", () => {
  const result = getMealDietaryConflicts(
    { tagIds: ["vegan"] },
    [{ tagIds: ["vegan"] }, { tagIds: ["halal"] }],
  );
  assert.deepEqual(result.missingTagIds, ["halal"]);
});

test("blocks allergens found in ingredient details", () => {
  const result = getMealDietaryConflicts(
    { tagIds: [], ingredientDetails: [{ allergenIds: ["peanuts"] }] },
    [{ allergenIds: ["peanuts"] }],
  );
  assert.deepEqual(result.blockedAllergenIds, ["peanuts"]);
});

test("allows a meal when no members have restrictions", () => {
  const result = getMealDietaryConflicts({ tagIds: [], allergenIds: [] }, [{}, {}]);
  assert.deepEqual(result, { missingTagIds: [], blockedAllergenIds: [] });
});
