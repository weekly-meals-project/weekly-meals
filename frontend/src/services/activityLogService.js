import {
  addDoc,
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from "firebase/firestore";
import { auth, db, firebaseConfigError } from "../firebase";

const ACTIVITY_LIMIT = 500;

export async function recordActivity(action, item, { targetUid } = {}) {
  try {
    const user = auth?.currentUser;
    if (!db) throw new Error(firebaseConfigError || "Firestore is not configured.");
    if (!user) throw new Error("A signed-in user is required to record activity.");
    const actorName = String(user.displayName || "").trim() || String(user.email || "").trim() || "Member";

    await addDoc(collection(db, "activityLogs"), {
      actorUid: user.uid,
      actorName: actorName.slice(0, 80),
      actorEmail: String(user.email || "").trim().slice(0, 254),
      action: String(action || "").trim(),
      item: String(item || action || "Activity").trim().slice(0, 180),
      ...(targetUid ? { targetUid: String(targetUid).slice(0, 128) } : {}),
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    console.error("Failed to record activity:", error);
    if (typeof window !== "undefined") window.dispatchEvent(new Event("app:activity-log-write-failed"));
    return false;
  }
}

export function subscribeActivityLogs(onChange, onError) {
  if (!db) throw new Error(firebaseConfigError || "Firestore is not configured.");
  const activityQuery = query(
    collection(db, "activityLogs"),
    orderBy("createdAt", "desc"),
    limit(ACTIVITY_LIMIT),
  );
  return onSnapshot(
    activityQuery,
    (snapshot) => onChange(snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() }))),
    onError,
  );
}
