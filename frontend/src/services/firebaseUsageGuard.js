const COOLDOWN_MS = 10 * 60 * 1000;
let cooldownUntil = 0;

export function isFirestoreQuotaError(error) {
  const code = String(error?.code || "").toLowerCase();
  const message = String(error?.message || "").toLowerCase();
  return code.includes("resource-exhausted")
    || code.includes("quota")
    || message.includes("quota")
    || message.includes("rate limit")
    || message.includes("too many requests");
}

export function recordFirestoreUsageError(error) {
  if (!isFirestoreQuotaError(error)) return false;
  cooldownUntil = Date.now() + COOLDOWN_MS;
  return true;
}

export function firestoreReadsPaused() {
  return Date.now() < cooldownUntil;
}

export function firestoreReadCooldownMs() {
  return Math.max(0, cooldownUntil - Date.now());
}

export function quotaErrorMessage(error) {
  return isFirestoreQuotaError(error)
    ? "Firebase quota or rate limit reached. The app paused Firestore reads for 10 minutes to protect the free daily limit."
    : "";
}
