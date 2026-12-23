import { HttpError } from "../utils/httpError.js";
import {
  addGroupMeal,
  addGroupMember,
  acceptGroupInvitation,
  createGroup,
  declineGroupInvitation,
  getGroupMembership,
  importGroupMeals,
  leaveGroup,
  saveGroupPreferences,
} from "../services/groupService.js";

const validId = (value) => typeof value === "string" && value.length > 0 && value.length <= 128 && !value.includes("/");

export async function readMembership(req, res) {
  res.json(await getGroupMembership(req.user.uid));
}

export async function createGroupHandler(req, res) {
  res.status(201).json(await createGroup(req.user.uid, req.body?.name));
}

export async function addMember(req, res) {
  if (!validId(req.params.groupId) || !validId(req.body?.uid)) {
    throw new HttpError(400, "Invalid group or user id.");
  }
  res.json(await addGroupMember(req.user.uid, req.params.groupId, req.body.uid));
}

export async function acceptInvitation(req, res) {
  if (!validId(req.params.invitationId)) throw new HttpError(400, "Invalid invitation id.");
  res.json(await acceptGroupInvitation(req.user.uid, req.params.invitationId));
}

export async function declineInvitation(req, res) {
  if (!validId(req.params.invitationId)) throw new HttpError(400, "Invalid invitation id.");
  res.json(await declineGroupInvitation(req.user.uid, req.params.invitationId));
}

export async function importMeals(req, res) {
  if (!validId(req.params.groupId)) throw new HttpError(400, "Invalid group id.");
  res.json(await importGroupMeals(req.user.uid, req.params.groupId));
}

export async function updatePreferences(req, res) {
  if (!validId(req.params.groupId)) throw new HttpError(400, "Invalid group id.");
  res.json(await saveGroupPreferences(req.user.uid, req.params.groupId, req.body));
}

export async function createGroupPlanning(req, res) {
  const { groupId } = req.params;
  const { mealId, date, slot } = req.body || {};
  if (!validId(groupId) || !validId(mealId)) throw new HttpError(400, "Invalid group or meal id.");
  res.status(201).json(await addGroupMeal(req.user.uid, groupId, mealId, date, slot));
}

export async function removeMembership(req, res) {
  await leaveGroup(req.user.uid);
  res.json({ removed: true });
}
