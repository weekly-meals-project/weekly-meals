import admin from "firebase-admin";
import { createHash } from "node:crypto";
import { db } from "../config/firebaseAdmin.js";
import { HttpError } from "../utils/httpError.js";
import { getMealDietaryConflicts } from "../utils/groupDietaryRules.js";

const ALLOWED_CATEGORIES = new Set(["starter", "main", "dessert", "entree", "plat"]);
const ALLOWED_SLOTS = new Set(["dejeuner", "diner"]);
const MAX_GROUP_MEMBERS = 20;

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function timestampValue(value) {
  if (value && typeof value.toMillis === "function") return value.toMillis();
  return value instanceof Date ? value.getTime() : 0;
}

async function removeMemberFromGroup(uid, groupSnapshot) {
  const groupRef = groupSnapshot.ref;
  const group = groupSnapshot.data();
  const plans = await groupRef.collection("plannings").get();
  const meals = await db.collection("meals").where("userId", "==", uid).get();
  const ownedGroupMeals = meals.docs.filter((meal) => meal.data().groupId === groupSnapshot.id);
  const ownedMealIds = new Set(ownedGroupMeals.map((meal) => meal.id));
  const ownedPlans = plans.docs.filter((plan) =>
    plan.data().addedBy === uid || ownedMealIds.has(plan.data().mealId));
  const ownedPlanIds = new Set(ownedPlans.map((plan) => plan.id));
  for (let offset = 0; offset < ownedPlans.length; offset += 450) {
    const batch = db.batch();
    ownedPlans.slice(offset, offset + 450).forEach((plan) => batch.delete(plan.ref));
    await batch.commit();
  }
  for (let offset = 0; offset < ownedGroupMeals.length; offset += 450) {
    const batch = db.batch();
    ownedGroupMeals.slice(offset, offset + 450).forEach((meal) => batch.update(meal.ref, {
      groupId: admin.firestore.FieldValue.delete(),
      updatedAt: new Date(),
    }));
    await batch.commit();
  }
  await db.runTransaction(async (transaction) => {
    const currentGroup = await transaction.get(groupRef);
    transaction.delete(groupRef.collection("preferences").doc(uid));
    if (!currentGroup.exists) return;
    const current = currentGroup.data();
    const memberUids = (current.memberUids || []).filter((memberUid) => memberUid !== uid);
    if (!memberUids.length) {
      transaction.delete(groupRef);
      return;
    }
    transaction.update(groupRef, {
      memberUids,
      importedMealUids: (Array.isArray(current.importedMealUids) ? current.importedMealUids : [])
        .filter((memberUid) => memberUid !== uid),
      ...(current.ownerUid === uid ? { ownerUid: memberUids[0] } : {}),
      updatedAt: new Date(),
    });
  });
  const currentGroup = await groupRef.get();
  if (!currentGroup.exists) {
    const remainingPlans = plans.docs.filter((plan) => !ownedPlanIds.has(plan.id));
    for (let offset = 0; offset < remainingPlans.length; offset += 450) {
      const batch = db.batch();
      remainingPlans.slice(offset, offset + 450).forEach((plan) => batch.delete(plan.ref));
      await batch.commit();
    }
  }
}

export async function getGroupMembership(uid) {
  const membershipRef = db.collection("groupMemberships").doc(uid);
  const membership = await membershipRef.get();
  if (membership.exists) {
    const groupId = membership.data().groupId;
    if (typeof groupId === "string" && groupId && !groupId.includes("/")) {
      const currentGroup = await db.collection("groups").doc(groupId).get();
      if (currentGroup.exists && currentGroup.data().memberUids?.includes(uid)) {
        return { group: { id: currentGroup.id, ...currentGroup.data() } };
      }
    }
  }
  const groups = await db.collection("groups").where("memberUids", "array-contains", uid).get();
  const groupById = new Map(groups.docs.map((snapshot) => [snapshot.id, snapshot]));

  if (!groupById.size) {
    if (membership.exists) await membershipRef.delete();
    return { group: null };
  }

  const storedGroup = membership.exists ? groupById.get(membership.data().groupId) : null;
  const chosen = storedGroup || [...groupById.values()].sort((a, b) =>
    timestampValue(a.data().createdAt) - timestampValue(b.data().createdAt) || a.id.localeCompare(b.id)
  )[0];

  await db.runTransaction(async (transaction) => {
    const [current, currentChosenGroup] = await Promise.all([
      transaction.get(membershipRef),
      transaction.get(chosen.ref),
    ]);
    if (!currentChosenGroup.exists || !currentChosenGroup.data().memberUids?.includes(uid)) {
      throw new HttpError(409, "Your group membership changed. Reload the page.");
    }
    if (current.exists && current.data().groupId !== chosen.id) {
      const currentGroup = await transaction.get(db.collection("groups").doc(current.data().groupId));
      if (currentGroup.exists && currentGroup.data().memberUids?.includes(uid)) {
        throw new HttpError(409, "Your group membership changed. Reload the page.");
      }
    }
    transaction.set(membershipRef, { groupId: chosen.id, reconciled: true, updatedAt: new Date() });
  });

  for (const snapshot of groupById.values()) {
    if (snapshot.id !== chosen.id) await removeMemberFromGroup(uid, snapshot);
  }

  const freshGroup = await chosen.ref.get();
  return {
    group: freshGroup.exists ? { id: freshGroup.id, ...freshGroup.data() } : null,
  };
}

export async function createGroup(uid, name) {
  const cleanName = typeof name === "string" ? name.trim() : "";
  if (!cleanName || cleanName.length > 60) throw new HttpError(400, "Enter a group name (up to 60 characters).");

  const existingGroups = await db.collection("groups").where("memberUids", "array-contains", uid).limit(1).get();
  if (!existingGroups.empty) throw new HttpError(409, "You can only belong to one group.");
  const groupRef = db.collection("groups").doc();
  const membershipRef = db.collection("groupMemberships").doc(uid);
  await db.runTransaction(async (transaction) => {
    const membership = await transaction.get(membershipRef);
    if (membership.exists) throw new HttpError(409, "You can only belong to one group.");
    transaction.create(groupRef, {
      name: cleanName,
      ownerUid: uid,
      memberUids: [uid],
      importedMealUids: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    transaction.create(membershipRef, { groupId: groupRef.id, reconciled: true, updatedAt: new Date() });
  });
  return { id: groupRef.id };
}

export async function addGroupMember(actorUid, groupId, targetUid) {
  const groupRef = db.collection("groups").doc(groupId);
  const targetGroups = await db.collection("groups").where("memberUids", "array-contains", targetUid).get();
  if (targetGroups.docs.some((group) => group.id !== groupId)) {
    throw new HttpError(409, "This person already belongs to another group.");
  }

  const actorMembershipRef = db.collection("groupMemberships").doc(actorUid);
  const targetMembershipRef = db.collection("groupMemberships").doc(targetUid);
  const targetDirectoryRef = db.collection("userDirectory").doc(targetUid);
  const actorDirectoryRef = db.collection("userDirectory").doc(actorUid);
  const invitationId = createHash("sha256").update(`${groupId}\0${targetUid}`).digest("hex");
  const invitationRef = db.collection("groupInvitations").doc(invitationId);
  let result = { invited: true };
  await db.runTransaction(async (transaction) => {
    const [groupSnapshot, actorMembership, targetMembership, targetProfile, actorProfile, invitation] = await Promise.all([
      transaction.get(groupRef),
      transaction.get(actorMembershipRef),
      transaction.get(targetMembershipRef),
      transaction.get(targetDirectoryRef),
      transaction.get(actorDirectoryRef),
      transaction.get(invitationRef),
    ]);
    if (!groupSnapshot.exists) throw new HttpError(404, "Group not found.");
    const group = groupSnapshot.data();
    const memberUids = Array.isArray(group.memberUids) ? group.memberUids : [];
    if (!memberUids.includes(actorUid)) throw new HttpError(403, "You are not a member of this group.");
    if (actorMembership.exists && actorMembership.data().groupId !== groupId) {
      throw new HttpError(409, "You can only belong to one group.");
    }
    if (!targetProfile.exists) throw new HttpError(404, "Registered user not found.");
    if (targetMembership.exists && targetMembership.data().groupId !== groupId) {
      throw new HttpError(409, "This person already belongs to another group.");
    }
    if (memberUids.includes(targetUid)) {
      result = { invited: false, alreadyMember: true };
      return;
    }
    if (memberUids.length >= MAX_GROUP_MEMBERS) {
      throw new HttpError(400, "This group has reached its 20-member limit.");
    }
    if (invitation.exists && invitation.data().status === "pending") {
      result = { invited: false, alreadyInvited: true };
      return;
    }
    if (!actorMembership.exists) {
      transaction.create(actorMembershipRef, { groupId, updatedAt: new Date() });
    }
    transaction.set(invitationRef, {
      groupId,
      groupName: group.name,
      inviterUid: actorUid,
      inviterName: actorProfile.data()?.displayName || actorProfile.data()?.email || "A group member",
      recipientUid: targetUid,
      recipientName: targetProfile.data()?.displayName || targetProfile.data()?.email || "",
      status: "pending",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  });
  return result;
}

export async function acceptGroupInvitation(uid, invitationId) {
  const invitationRef = db.collection("groupInvitations").doc(invitationId);
  return db.runTransaction(async (transaction) => {
    const invitation = await transaction.get(invitationRef);
    if (!invitation.exists || invitation.data().recipientUid !== uid) {
      throw new HttpError(404, "Group invitation not found.");
    }
    const data = invitation.data();
    const groupRef = db.collection("groups").doc(data.groupId);
    const membershipRef = db.collection("groupMemberships").doc(uid);
    const [groupSnapshot, membership] = await Promise.all([
      transaction.get(groupRef),
      transaction.get(membershipRef),
    ]);
    if (!groupSnapshot.exists) throw new HttpError(404, "This group no longer exists.");
    const group = groupSnapshot.data();
    const memberUids = Array.isArray(group.memberUids) ? group.memberUids : [];
    if (data.status === "accepted" && membership.exists && membership.data().groupId === data.groupId) {
      return { accepted: true, groupId: data.groupId, alreadyAccepted: true };
    }
    if (data.status !== "pending") throw new HttpError(409, "This invitation is no longer pending.");
    if (membership.exists && membership.data().groupId !== data.groupId) {
      throw new HttpError(409, "You already belong to another group.");
    }
    if (!memberUids.includes(uid) && memberUids.length >= MAX_GROUP_MEMBERS) {
      throw new HttpError(400, "This group has reached its 20-member limit.");
    }
    if (!memberUids.includes(uid)) {
      transaction.update(groupRef, { memberUids: [...memberUids, uid], updatedAt: new Date() });
    }
    if (!membership.exists) {
      transaction.create(membershipRef, { groupId: data.groupId, reconciled: true, updatedAt: new Date() });
    }
    transaction.update(invitationRef, { status: "accepted", respondedAt: new Date(), updatedAt: new Date() });
    return { accepted: true, groupId: data.groupId };
  });
}

export async function declineGroupInvitation(uid, invitationId) {
  const invitationRef = db.collection("groupInvitations").doc(invitationId);
  return db.runTransaction(async (transaction) => {
    const invitation = await transaction.get(invitationRef);
    if (!invitation.exists || invitation.data().recipientUid !== uid) {
      throw new HttpError(404, "Group invitation not found.");
    }
    if (invitation.data().status !== "pending") {
      throw new HttpError(409, "This invitation is no longer pending.");
    }
    transaction.update(invitationRef, { status: "declined", respondedAt: new Date(), updatedAt: new Date() });
    return { declined: true };
  });
}

export async function importGroupMeals(uid, groupId) {
  const membershipRef = db.collection("groupMemberships").doc(uid);
  const groupRef = db.collection("groups").doc(groupId);
  const [membership, groupSnapshot] = await Promise.all([membershipRef.get(), groupRef.get()]);
  if (!membership.exists || membership.data().groupId !== groupId) {
    throw new HttpError(403, "You are not a member of this group.");
  }
  if (!groupSnapshot.exists || !groupSnapshot.data().memberUids.includes(uid)) {
    throw new HttpError(403, "You are not a member of this group.");
  }
  const importedMealUids = Array.isArray(groupSnapshot.data().importedMealUids)
    ? groupSnapshot.data().importedMealUids
    : [];
  if (importedMealUids.includes(uid)) return { imported: 0, alreadyImported: true };

  const meals = await db.collection("meals").where("userId", "==", uid).get();
  const imports = meals.docs.filter((meal) => !meal.data().isShared && !meal.data().groupId);
  for (let offset = 0; offset < imports.length; offset += 450) {
    const batch = db.batch();
    imports.slice(offset, offset + 450).forEach((meal) => batch.update(meal.ref, { groupId, updatedAt: new Date() }));
    await batch.commit();
  }

  await db.runTransaction(async (transaction) => {
    const [currentMembership, currentGroup] = await Promise.all([
      transaction.get(membershipRef),
      transaction.get(groupRef),
    ]);
    if (!currentMembership.exists || currentMembership.data().groupId !== groupId
      || !currentGroup.exists || !currentGroup.data().memberUids?.includes(uid)) {
      throw new HttpError(403, "You are not a member of this group.");
    }
    const currentImports = Array.isArray(currentGroup.data().importedMealUids)
      ? currentGroup.data().importedMealUids
      : [];
    if (!currentImports.includes(uid)) {
      transaction.update(groupRef, { importedMealUids: [...currentImports, uid], updatedAt: new Date() });
    }
  });
  return { imported: imports.length };
}

export async function saveGroupPreferences(uid, groupId, input) {
  const cleanIds = (value, label) => {
    if (!Array.isArray(value) || value.length > 50 || value.some((id) => typeof id !== "string" || !id || id.length > 128)) {
      throw new HttpError(400, `${label} are invalid.`);
    }
    return [...new Set(value)];
  };
  const tagIds = cleanIds(input?.tagIds, "Required tags");
  const allergenIds = cleanIds(input?.allergenIds, "Allergens");
  const groupRef = db.collection("groups").doc(groupId);
  const membershipRef = db.collection("groupMemberships").doc(uid);
  const preferenceRef = groupRef.collection("preferences").doc(uid);

  await db.runTransaction(async (transaction) => {
    const [groupSnapshot, membership] = await Promise.all([
      transaction.get(groupRef),
      transaction.get(membershipRef),
    ]);
    if (!groupSnapshot.exists || !membership.exists || membership.data().groupId !== groupId) {
      throw new HttpError(403, "You are not a member of this group.");
    }
    const group = groupSnapshot.data();
    if (!group.memberUids.includes(uid)) throw new HttpError(403, "You are not a member of this group.");
    const preferenceSnapshots = await Promise.all(group.memberUids.map((memberUid) =>
      transaction.get(groupRef.collection("preferences").doc(memberUid))));
    const planSnapshot = await transaction.get(groupRef.collection("plannings"));
    const memberPreferences = preferenceSnapshots.map((snapshot, index) => {
      if (group.memberUids[index] === uid) return { tagIds, allergenIds };
      return snapshot.exists ? snapshot.data() : {};
    });
    const today = new Date().toISOString().slice(0, 10);
    const conflicts = planSnapshot.docs
      .filter((plan) => String(plan.data().date || "") >= today)
      .filter((plan) => {
        const { missingTagIds, blockedAllergenIds } = getMealDietaryConflicts(plan.data(), memberPreferences);
        return missingTagIds.length > 0 || blockedAllergenIds.length > 0;
      })
      .map((plan) => plan.data().mealName || "Unnamed meal");
    if (conflicts.length) {
      throw new HttpError(409, `Update blocked: remove or replace these planned meals first: ${[...new Set(conflicts)].join(", ")}.`);
    }
    transaction.set(preferenceRef, { tagIds, allergenIds, updatedAt: new Date() });
  });
  return { saved: true };
}

export async function leaveGroup(uid) {
  const groups = await db.collection("groups").where("memberUids", "array-contains", uid).get();
  for (const group of groups.docs) await removeMemberFromGroup(uid, group);
  await db.collection("groupMemberships").doc(uid).delete();
}

export async function addGroupMeal(uid, groupId, mealId, date, slot) {
  if (!isValidDate(date) || !ALLOWED_SLOTS.has(slot)) {
    throw new HttpError(400, "Choose a valid date and mealtime.");
  }

  const groupRef = db.collection("groups").doc(groupId);
  const mealRef = db.collection("meals").doc(mealId);
  const planRef = groupRef.collection("plannings").doc();
  const membershipRef = db.collection("groupMemberships").doc(uid);

  return db.runTransaction(async (transaction) => {
    const [groupSnapshot, mealSnapshot, membership] = await Promise.all([
      transaction.get(groupRef),
      transaction.get(mealRef),
      transaction.get(membershipRef),
    ]);
    if (!groupSnapshot.exists) throw new HttpError(404, "Group not found.");
    const group = groupSnapshot.data();
    const memberUids = Array.isArray(group.memberUids) ? group.memberUids : [];
    if (!membership.exists || membership.data().groupId !== groupId || !memberUids.includes(uid)) {
      throw new HttpError(403, "You are not a member of this group.");
    }
    if (!mealSnapshot.exists) throw new HttpError(404, "Meal not found.");
    const meal = mealSnapshot.data();
    const isGroupMeal = memberUids.includes(meal.userId)
      && (!meal.groupId || meal.groupId === groupId);
    const isPublicSharedMeal = meal.isShared === true && !meal.groupId;
    if (!isGroupMeal && !isPublicSharedMeal) {
      throw new HttpError(404, "Meal not found in the shared library.");
    }
    if (!memberUids.length || memberUids.length > MAX_GROUP_MEMBERS) throw new HttpError(400, "This group has an invalid number of members.");

    const preferenceSnapshots = await Promise.all(memberUids.map((memberUid) =>
      transaction.get(groupRef.collection("preferences").doc(memberUid))));
    if (!ALLOWED_CATEGORIES.has(meal.category)) throw new HttpError(400, "This meal has an invalid category.");
    const memberPreferences = preferenceSnapshots
      .filter((snapshot) => snapshot.exists)
      .map((snapshot) => snapshot.data());
    const { missingTagIds, blockedAllergenIds } = getMealDietaryConflicts(meal, memberPreferences);
    if (missingTagIds.length || blockedAllergenIds.length) {
      throw new HttpError(400, "This meal does not meet every group member’s tag and allergen requirements.");
    }

    const mealTags = Array.isArray(meal.tagIds) ? meal.tagIds : [];
    const allergens = [...new Set([
      ...(Array.isArray(meal.allergenIds) ? meal.allergenIds : []),
      ...(Array.isArray(meal.ingredientDetails)
        ? meal.ingredientDetails.flatMap((ingredient) => Array.isArray(ingredient?.allergenIds) ? ingredient.allergenIds : [])
        : []),
    ])];
    transaction.create(planRef, {
      groupId,
      mealId,
      mealName: meal.name,
      category: meal.category,
      date,
      slot,
      tagIds: mealTags,
      allergenIds: allergens,
      addedBy: uid,
      createdAt: new Date(),
    });
    if (isGroupMeal && !meal.groupId) {
      transaction.update(mealRef, { groupId, updatedAt: new Date() });
    }
    return { id: planRef.id };
  });
}
