// Firestore: users/{uid}. The document id is the Firebase Auth UID, so duplicates are impossible.
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { updateProfile } from "firebase/auth";
import { auth, db } from "../firebase";
import { isValidName } from "../utils/profile";
import { apiRequest } from "./apiClient";
import { deleteMealImageByUrl } from "./mealsService";

const ref = (uid) => doc(db, "users", uid);
export const providerOf = (user) => (user.providerData.some((p) => p.providerId === "google.com") ? "google" : "password");

export async function syncUserDirectory(user, profile = {}) {
  if (!user || !user.emailVerified || !db) return;
  const displayName = String(profile.displayName || user.displayName || "").trim();
  const email = String(user.email || "").trim();
  const photoURL = profile.photoURL || user.photoURL || null;
  const next = {
    uid: user.uid,
    displayName,
    email,
    photoURL,
    searchName: displayName.toLowerCase(),
    searchEmail: email.toLowerCase(),
  };
  const cacheKey = `mwm_directory_${user.uid}`;
  try {
    if (localStorage.getItem(cacheKey) === JSON.stringify(next)) return;
  } catch {
    // Continue if browser storage is unavailable.
  }
  const directoryRef = doc(db, "userDirectory", user.uid);
  const directorySnap = await getDoc(directoryRef);
  const current = directorySnap.exists() ? directorySnap.data() : null;
  if (current
    && current.uid === next.uid
    && current.displayName === next.displayName
    && current.email === next.email
    && current.photoURL === next.photoURL
    && current.searchName === next.searchName
    && current.searchEmail === next.searchEmail) {
    try { localStorage.setItem(cacheKey, JSON.stringify(next)); } catch {}
    return;
  }
  await setDoc(directoryRef, { ...next, updatedAt: serverTimestamp() }, { merge: true });
  try { localStorage.setItem(cacheKey, JSON.stringify(next)); } catch {}
}

// Creates users/{uid} if it does not exist; upgrades an older document safely (adds only missing fields).
// A valid name (typed by the user or provided by Google) makes the profile complete immediately.
export async function ensureUserProfile(user, { name = "" } = {}) {
  const r = ref(user.uid);
  const snap = await getDoc(r);
  if (snap.exists()) {
    const d = snap.data(), add = {};
    if (!d.uid) add.uid = user.uid;
    if (!d.provider) add.provider = providerOf(user);
    if (Object.keys(add).length) await updateDoc(r, { ...add, updatedAt: serverTimestamp() });
    return;
  }
  const displayName = (name || user.displayName || "").trim();
  try {
    await setDoc(r, {
      uid: user.uid,
      email: user.email,
      displayName,
      photoURL: user.photoURL || null,
      provider: providerOf(user),
      emailVerified: user.emailVerified,
      role: "user",
      profileCompleted: isValidName(displayName),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (e) { // a concurrent call may have created it first: that is fine
    if (!(await getDoc(r)).exists()) throw e;
  }
}

// Saves the name to Firebase Auth (updateProfile) and Firestore; marks the profile completed.
export async function completeProfile(user, name) {
  const displayName = name.trim();
  await updateProfile(user, { displayName });
  await ensureUserProfile(user, { name: displayName });
  await updateDoc(ref(user.uid), { displayName, profileCompleted: true, updatedAt: serverTimestamp() });
}

export async function updateUserProfile(user, { name }) {
  const displayName = name.trim();
  if (auth.currentUser && auth.currentUser.displayName !== displayName) await updateProfile(auth.currentUser, { displayName });
  await updateDoc(ref(user.uid), { displayName, updatedAt: serverTimestamp() });
}

export async function updateUserPhoto(user, photoURL) {
  const currentUser = auth.currentUser || user;
  await updateProfile(currentUser, { photoURL });
  await updateDoc(ref(user.uid), { photoURL, updatedAt: serverTimestamp() });
}

export const markProfileCompleted = (uid) => updateDoc(ref(uid), { profileCompleted: true, updatedAt: serverTimestamp() });
export const markEmailVerified = (uid) => updateDoc(ref(uid), { emailVerified: true, updatedAt: serverTimestamp() });

// Deletes the user's Firestore data (used by "Delete my account").
export async function deleteUserData(uid) {
  try {
    await apiRequest("/groups/membership", { method: "DELETE" });
  } catch (error) {
    console.warn("Could not remove group membership during account deletion:", error);
  }
  for (const name of ["meals", "plannings", "reviews"]) {
    const snap = await getDocs(query(collection(db, name), where("userId", "==", uid)));
    if (name === "meals") {
      await Promise.all(snap.docs.map((d) => deleteMealImageByUrl(d.data().imageUrl)));
    }
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  }
  await deleteDoc(doc(db, "userDirectory", uid));
  await deleteDoc(ref(uid));
}
