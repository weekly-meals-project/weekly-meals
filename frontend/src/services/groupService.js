import {
  collection,
  documentId,
  doc,
  endAt,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  startAt,
  where,
} from "firebase/firestore";
import { db } from "../firebase";
import { apiRequest } from "./apiClient";

const memberPreferences = (groupId) => collection(db, "groups", groupId, "preferences");

export function resolveGroupMembership() {
  return apiRequest("/groups/membership");
}

export function subscribeGroup(groupId, onChange, onError) {
  return onSnapshot(doc(db, "groups", groupId), (snapshot) => {
    onChange(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null);
  }, onError);
}

export async function createGroup(name) {
  const cleanName = name.trim();
  if (!cleanName || cleanName.length > 60) throw new Error("Enter a group name (up to 60 characters).");
  return apiRequest("/groups", {
    method: "POST",
    body: { name: cleanName },
  });
}

export async function searchGroupUsers(searchTerm, currentUid) {
  const term = searchTerm.trim().toLowerCase();
  if (term.length < 2) return [];
  const directory = collection(db, "userDirectory");
  const queries = [
    query(directory, orderBy("searchName"), startAt(term), endAt(`${term}\uf8ff`)),
    query(directory, orderBy("searchEmail"), startAt(term), endAt(`${term}\uf8ff`)),
  ];
  const results = await Promise.all(queries.map((searchQuery) => getDocs(searchQuery)));
  const unique = new Map();
  for (const snapshot of results) {
    for (const item of snapshot.docs) {
      if (item.id !== currentUid) unique.set(item.id, { uid: item.id, ...item.data() });
    }
  }
  return [...unique.values()].slice(0, 10);
}

export async function addGroupMember(groupId, person) {
  return apiRequest(`/groups/${encodeURIComponent(groupId)}/members`, {
    method: "POST",
    body: { uid: person.uid },
  });
}

export async function acceptGroupInvitation(invitationId) {
  return apiRequest(`/groups/invitations/${encodeURIComponent(invitationId)}/accept`, { method: "POST" });
}

export async function declineGroupInvitation(invitationId) {
  return apiRequest(`/groups/invitations/${encodeURIComponent(invitationId)}/decline`, { method: "POST" });
}

export function subscribeGroupInvitations(uid, onChange, onError) {
  const invitationsQuery = query(collection(db, "groupInvitations"), where("recipientUid", "==", uid));
  return onSnapshot(invitationsQuery, (snapshot) => {
    const invitations = snapshot.docs
      .map((item) => {
        const data = item.data();
        return {
          id: item.id,
          ...data,
          createdAt: data.createdAt?.toDate
            ? data.createdAt.toDate().toISOString()
            : new Date(data.createdAt).toISOString(),
        };
      })
      .filter((invitation) => invitation.status === "pending")
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    onChange(invitations);
  }, onError);
}

export function importGroupMeals(groupId) {
  return apiRequest(`/groups/${encodeURIComponent(groupId)}/import-meals`, {
    method: "POST",
    body: {},
    timeoutMs: 60000,
  });
}

export function subscribeGroupMemberProfiles(memberUids, onChange, onError) {
  if (!memberUids.length) {
    onChange({});
    return () => {};
  }
  const profilesQuery = query(
    collection(db, "userDirectory"),
    where(documentId(), "in", memberUids),
  );
  return onSnapshot(profilesQuery, (snapshot) => {
    onChange(Object.fromEntries(snapshot.docs.map((item) => [item.id, item.data()])));
  }, onError);
}

export function subscribeGroupPreferences(groupId, memberUids, onChange, onError) {
  if (!memberUids.length) {
    onChange({});
    return () => {};
  }
  const preferencesQuery = query(
    memberPreferences(groupId),
    where(documentId(), "in", memberUids),
  );
  return onSnapshot(preferencesQuery, (snapshot) => {
    const values = Object.fromEntries(memberUids.map((uid) => [
      uid,
      { tagIds: [], allergenIds: [] },
    ]));
    snapshot.docs.forEach((item) => { values[item.id] = item.data(); });
    onChange(values);
  }, onError);
}

export function saveGroupPreferences(groupId, uid, tagIds, allergenIds) {
  return apiRequest(`/groups/${encodeURIComponent(groupId)}/preferences`, {
    method: "PUT",
    body: { tagIds: [...new Set(tagIds)], allergenIds: [...new Set(allergenIds)] },
  });
}

