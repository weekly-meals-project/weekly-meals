// TP5 - Simulated session expiration (localStorage only; Firebase authentication is untouched).
// The expiry date is written at each login and checked on every route change by App.jsx.
const EXPIRY_KEY = "mwm_session_exp";      // expiry timestamp, cleared on logout / expiry
const EXPIRED_FLAG = "mwm_session_expired"; // one-shot "show the message" flag (consumed by the login page)

/** Default simulated session length: 7 days. */
export const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

/** (Re)starts the simulated session. Called after every successful login. */
export function startSession(durationMs = SESSION_DURATION_MS) {
  try {
    localStorage.setItem(EXPIRY_KEY, String(Date.now() + durationMs));
    sessionStorage.removeItem(EXPIRED_FLAG);
  } catch { /* storage unavailable: the real Firebase session still works */ }
}

/** Clears the simulated token ("clear relevant session data"). */
export function endSession() {
  try { localStorage.removeItem(EXPIRY_KEY); } catch { /* ignore */ }
}

/** True when a simulated token exists and is past its expiry date. */
export function isSessionExpired() {
  try {
    const expiry = Number(localStorage.getItem(EXPIRY_KEY));
    return expiry > 0 && Date.now() > expiry;
  } catch { return false; }
}

/** Arms the one-shot "Votre session a expiré" flag, consumed by the login page. */
export function flagSessionExpired() {
  try { sessionStorage.setItem(EXPIRED_FLAG, "1"); } catch { /* ignore */ }
}

/** Reads and clears the expired flag: true at most once, so no redirect loop can hang on it. */
export function consumeSessionExpired() {
  try {
    if (sessionStorage.getItem(EXPIRED_FLAG) !== "1") return false;
    sessionStorage.removeItem(EXPIRED_FLAG);
    return true;
  } catch { return false; }
}
