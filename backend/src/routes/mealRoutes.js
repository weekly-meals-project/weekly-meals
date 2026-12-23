import { Router } from "express";
import { cleanupMealImage, createMeal, deleteMeal, updateMeal } from "../controllers/mealController.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { asyncHandler } from "../utils/httpError.js";

const router = Router();
router.delete("/images/cleanup", requireAuth, asyncHandler(cleanupMealImage));
router.post("/", requireAuth, asyncHandler(createMeal));
router.put("/:id", requireAuth, asyncHandler(updateMeal));
router.delete("/:id", requireAuth, asyncHandler(deleteMeal));
export default router;
