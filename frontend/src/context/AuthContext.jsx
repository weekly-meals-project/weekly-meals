import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "../firebase";
import { refreshVerification } from "../services/authService";
import { ensureUserProfile, markEmailVerified, markProfileCompleted, syncUserDirectory } from "../services/userService";
import { isValidName, profileName } from "../utils/profile";
import { firestoreReadCooldownMs, firestoreReadsPaused, quotaErrorMessage, recordFirestoreUsageError } from "../services/firebaseUsageGuard";

const AuthContext = createContext(null);
export { AuthContext };
export const useAuth = () => useContext(AuthContext);

/**
 * Single source of truth for the session.
 *  profile: undefined = loading · null = no document · object = loaded
 *  profileError: the profile could not be read (offline, rules not deployed...) -> never treated as "name missing"
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(undefined);
  const [profileError, setProfileError] = useState(false);
  const [profileErrorInfo, setProfileErrorInfo] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [, bump] = useState(0);

  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return undefined;
    }
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (!u) {
        setProfile(undefined);
        setProfileError(false);
        setProfileErrorInfo("");
      }
      setLoading(false);
    });
  }, []);
  useEffect(() => {
    if (!user || !db) return undefined;
    setProfileError(false); setProfileErrorInfo("");
    if (firestoreReadsPaused()) {
      const cooldown = firestoreReadCooldownMs();
      setProfileErrorInfo(quotaErrorMessage({ code: "resource-exhausted" }));
      setProfileError(true);
      const timeout = window.setTimeout(() => setAttempt((n) => n + 1), cooldown);
      return () => window.clearTimeout(timeout);
    }
    return onSnapshot(
      doc(db, "users", user.uid),
      (snapshot) => setProfile(snapshot.exists() ? snapshot.data() : null),
      (error) => {
        recordFirestoreUsageError(error);
        console.error("Firestore profile error:", error);
        setProfileErrorInfo(`${error.code || "error"}: ${error.message || ""}`);
        setProfileError(true);
      },
    );
  }, [user?.uid, attempt]);

  const verified = !!user?.emailVerified;
  // Self-healing, all silent: keep Firestore consistent with Firebase Auth so users are never asked for data we already have.
  useEffect(() => {
    if (!user || !verified || profile === undefined) return;
    if (profile === null && isValidName(user.displayName)) ensureUserProfile(user).catch(() => {});
    else if (profile && profile.emailVerified === false) markEmailVerified(user.uid).catch(() => {});
    if (profile && profile.profileCompleted === false && isValidName(profileName(profile))) markProfileCompleted(user.uid).catch(() => {});
  }, [user, verified, profile]);

  useEffect(() => {
    if (!user || !verified || !profile || profile === undefined) return;
    syncUserDirectory(user, profile).catch((error) => console.error("Could not update user search directory:", error));
  }, [user, verified, profile]);

  const refreshUser = useCallback(async () => { const ok = await refreshVerification(); bump((n) => n + 1); return ok; }, []);
  const retryProfile = useCallback(() => setAttempt((n) => n + 1), []);

  const value = useMemo(() => ({ user, profile, profileError, profileErrorInfo, loading, verified, refreshUser, retryProfile }), [user, profile, profileError, profileErrorInfo, loading, verified, refreshUser, retryProfile]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
