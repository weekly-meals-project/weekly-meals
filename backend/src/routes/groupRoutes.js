import { Router } from "express";
import {
  addMember,
  acceptInvitation,
  createGroupHandler,
  createGroupPlanning,
  declineInvitation,
  importMeals,
  readMembership,
  removeMembership,
  updatePreferences,
} from "../controllers/groupController.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { asyncHandler } from "../utils/httpError.js";

const router = Router();
router.get("/membership", requireAuth, asyncHandler(readMembership));
router.post("/", requireAuth, asyncHandler(createGroupHandler));
router.post("/invitations/:invitationId/accept", requireAuth, asyncHandler(acceptInvitation));
router.post("/invitations/:invitationId/decline", requireAuth, asyncHandler(declineInvitation));
router.post("/:groupId/members", requireAuth, asyncHandler(addMember));
router.post("/:groupId/import-meals", requireAuth, asyncHandler(importMeals));
router.put("/:groupId/preferences", requireAuth, asyncHandler(updatePreferences));
router.post("/:groupId/plannings", requireAuth, asyncHandler(createGroupPlanning));
router.delete("/membership", requireAuth, asyncHandler(removeMembership));
export default router;
