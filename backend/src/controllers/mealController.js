import * as mealService from "../services/mealService.js";
import { HttpError } from "../utils/httpError.js";

export async function createMeal(req, res) {
  res.status(201).json(await mealService.createMeal(req.user.uid, req.body));
}

export async function updateMeal(req, res) {
  const { id } = req.params;
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new HttpError(400, "Invalid meal id.");
  res.json(await mealService.updateMeal(req.user.uid, id, req.body));
}

export async function deleteMeal(req, res) {
  const { id } = req.params;
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new HttpError(400, "Invalid meal id.");
  res.json(await mealService.deleteMeal(req.user.uid, id));
}

export async function cleanupMealImage(req, res) {
  const imageUrl = typeof req.body?.imageUrl === "string" ? req.body.imageUrl : "";
  res.json(await mealService.cleanupImage(imageUrl));
}
