// All Firebase Authentication operations. UI components never call Firebase Auth directly.
import {
  EmailAuthProvider, browserLocalPersistence, browserSessionPersistence, createUserWithEmailAndPassword, deleteUser,
  reauthenticateWithCredential, sendEmailVerification, sendPasswordResetEmail, setPersistence, signInWithEmailAndPassword,
  signInWithPopup, signOut, updatePassword, updateProfile,
} from "firebase/auth";
import { auth, googleProvider } from "../firebase";
import { recordActivity } from "./activityLogService";
import { deleteUserData, ensureUserProfile } from "./userService";
import { endSession, startSession } from "../utils/session";

const MESSAGES = {
  "auth/email-already-in-use": "This email is already registered. Try logging in instead.",
  "auth/invalid-email": "Enter a valid email address.",
  "auth/invalid-credential": "Incorrect email or password.",
  "auth/wrong-password": "Incorrect email or password.",
  "auth/user-not-found": "No account found with this email.",
  "auth/user-disabled": "This account has been disabled.",
  "auth/too-many-requests": "Too many attempts. Please wait a few minutes and try again.",
  "auth/weak-password": "Password must be at least 8 characters.",
  "auth/network-request-failed": "Network error. Check your connection and try again.",
  "auth/requires-recent-login": "For security, please log out, log in again, then retry.",
  "auth/popup-blocked": "Your browser blocked the Google popup. Allow popups and try again.",
  "auth/account-exists-with-different-credential": "An account already exists with this email using another sign-in method.",
  "auth/operation-not-allowed": "This sign-in method is not enabled. In Firebase Console > Authentication > Sign-in method, enable Email/Password (and Google).",
  "auth/invalid-api-key": "Firebase API key is missing or wrong. Check frontend/.env and restart npm run dev.",
  "auth/unauthorized-domain": "This address is not authorized. Open the site as http://localhost:5173, or add the domain in Authentication > Settings > Authorized domains.",
  "auth/configuration-not-found": "Authentication is not set up yet. In Firebase Console > Authentication, click Get started.",
  "auth/unauthorized-continue-uri": "This website's domain is not authorized in Firebase (Authentication > Settings > Authorized domains).",
  "permission-denied": "Database access was refused. Make sure the Firestore rules are deployed.",
  unavailable: "The database is unreachable right now. Try again in a moment.",
};
// Returns a user-friendly message, or null when the user simply cancelled (e.g. closed the Google popup).
export function errorMessage(err) {
  const c = err?.code || "";
  if (c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request") return null;
  return MESSAGES[c] || MESSAGES[c.replace("firestore/", "")] || (err?.message && !c ? err.message : "Something went wrong. Please try again.");
}

// ---- email verification link (Firebase standard sendEmailVerification) ----
const SENT_KEY = (uid) => `mwm_verify_sent_${uid}`;
const COOLDOWN_MS = 60 * 1000;
export const lastVerificationSent = (uid) => Number(localStorage.getItem(SENT_KEY(uid)) || 0);

export async function sendVerification(user) {
  const wait = COOLDOWN_MS - (Date.now() - lastVerificationSent(user.uid)); // avoids sending several emails in a row
  if (wait > 0) throw new Error(`Please wait ${Math.ceil(wait / 1000)}s before requesting another email.`);
  localStorage.setItem(SENT_KEY(user.uid), String(Date.now()));
  try { await sendEmailVerification(user, { url: `${window.location.origin}/verify-email` }); }
  catch (e) { localStorage.removeItem(SENT_KEY(user.uid)); throw e; }
}

// Re-reads the user from Firebase (reload) and refreshes the token so Firestore rules see email_verified.
export async function refreshVerification() {
  if (!auth.currentUser) return false;
  const wasVerified = auth.currentUser.emailVerified;
  await auth.currentUser.reload();
  if (auth.currentUser.emailVerified) await auth.currentUser.getIdToken(true);
  if (!wasVerified && auth.currentUser.emailVerified) await recordActivity("account_verified", "Email address verified");
  return auth.currentUser.emailVerified;
}

// ---- sign up / log in ----
export async function registerWithEmail({ name, email, password }) {
  await setPersistence(auth, browserLocalPersistence);
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  startSession(); // simulated TP5 session token (see utils/session.js)
  try {
    await updateProfile(user, { displayName: name.trim() });
    await ensureUserProfile(user, { name });
  } catch (e) { // never leave a half-created account behind: it would block the user from registering again
    await deleteUser(user).catch(() => {});
    throw e;
  }
  await sendVerification(user).catch(() => {}); // the verification page offers a resend if this fails
  await recordActivity("account_signup", "Created an account");
  return user;
}

export async function loginWithEmail({ email, password, remember }) {
  await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
  const { user } = await signInWithEmailAndPassword(auth, email, password);
  startSession(); // simulated TP5 session token (see utils/session.js)
  await ensureUserProfile(user); // creates a missing profile / adds missing fields to an older one
  await recordActivity("account_login", "Signed in with email");
  return user;
}

export async function loginWithGoogle() {
  await setPersistence(auth, browserLocalPersistence);
  const { user } = await signInWithPopup(auth, googleProvider);
  startSession(); // simulated TP5 session token (see utils/session.js)
  await ensureUserProfile(user); // Google's email is already verified: no extra verification step
  await recordActivity("account_login", "Signed in with Google");
  return user;
}

// ---- password ----
const RESET_KEY = "mwm_reset_last";
export async function resetPassword(email) {
  const left = 60000 - (Date.now() - Number(localStorage.getItem(RESET_KEY) || 0));
  if (left > 0) throw new Error(`Please wait ${Math.ceil(left / 1000)}s before requesting another email.`);
  await sendPasswordResetEmail(auth, email.trim());
  localStorage.setItem(RESET_KEY, String(Date.now()));
}

export async function changePassword(current, next) {
  const u = auth.currentUser;
  await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, current));
  await updatePassword(u, next);
  await recordActivity("account_password_change", "Changed account password");
}

// ---- session / account ----
export async function logout() {
  await recordActivity("account_logout", "Signed out");
  endSession(); // clear the simulated token with the real Firebase session
  await signOut(auth);
}

export async function deleteMyAccount() {
  const u = auth.currentUser;
  if (Date.now() - new Date(u.metadata.lastSignInTime).getTime() > 5 * 60 * 1000) { // Firebase requires a recent login
    throw Object.assign(new Error("recent login required"), { code: "auth/requires-recent-login" });
  }
  await recordActivity("account_delete", "Deleted account");
  await deleteUserData(u.uid);
  endSession();
  await deleteUser(u);
}
