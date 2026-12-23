// TP5 - Persistent notification logic (Notification Center). Pure functions only: no React here,
// so the rules (who sees what, read state, de-duplication) can be tested on their own.
//
// Notification shape:
//   { id, userId, role, title, message, type, isRead, createdAt (ISO), dedupeKey? }
//   userId: the owner's uid for personal notifications, null for role-wide (admin) notifications.
//   role:   "member" | "admin" — a notification is only ever shown to users of that role.

export const NOTIFICATION_TYPES = ["success", "error", "warning", "info"];
export const MAX_NOTIFICATIONS = 100;
const STORAGE_PREFIX = "mwm_notifications:"; // one list per account, so two users on one browser never mix

export const roleFor = (isAdminUser) => (isAdminUser ? "admin" : "member");

/** Creates one notification. `dedupeKey` lets repeated events update a single unread notification. */
export function createNotification({ userId = null, role = "member", title, message = "", type = "info", dedupeKey, createdAt = new Date(), isRead = false, id }) {
  return {
    id: id ?? `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    userId,
    role,
    title: String(title ?? ""),
    message: String(message ?? ""),
    type: NOTIFICATION_TYPES.includes(type) ? type : "info",
    isRead: Boolean(isRead),
    createdAt: new Date(createdAt).toISOString(),
    ...(dedupeKey ? { dedupeKey } : {}),
  };
}

const isStoredNotification = (item) =>
  Boolean(item) && typeof item.id === "string" && typeof item.title === "string" && typeof item.createdAt === "string";

/** Reads the saved list for one account. Returns null when nothing was saved yet (first visit). */
export function loadNotifications(uid) {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + uid);
    if (raw === null) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isStoredNotification) : null;
  } catch {
    return null; // unreadable storage: fall back to fresh seed data rather than crashing the app
  }
}

export function saveNotifications(uid, list) {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + uid, JSON.stringify(list.slice(0, MAX_NOTIFICATIONS)));
  } catch {
    /* storage full or unavailable: the in-memory list still works for this visit */
  }
}

/** Does this notification belong to the signed-in account and its role? */
export function isVisibleTo(item, { uid, role }) {
  return item.role === role && (item.userId === null || item.userId === uid);
}

/** Notifications for this scope, newest first. */
export function visibleNotifications(list, scope) {
  return list
    .filter((item) => isVisibleTo(item, scope))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

/**
 * Adds a notification. With a dedupeKey, an existing UNREAD notification with the same key
 * (same owner and role) is refreshed in place instead, so "Shopping list updated" does not
 * pile up every time a checkbox is ticked.
 */
export function addNotification(list, item) {
  if (item.dedupeKey) {
    const index = list.findIndex((existing) =>
      existing.dedupeKey === item.dedupeKey && !existing.isRead
      && existing.role === item.role && existing.userId === item.userId);
    if (index >= 0) {
      const next = [...list];
      next[index] = { ...next[index], title: item.title, message: item.message, type: item.type, createdAt: item.createdAt };
      return next;
    }
  }
  return [item, ...list].slice(0, MAX_NOTIFICATIONS);
}

export const markNotificationRead = (list, id) =>
  list.map((item) => (item.id === id ? { ...item, isRead: true } : item));

export const markAllNotificationsRead = (list, scope) =>
  list.map((item) => (isVisibleTo(item, scope) ? { ...item, isRead: true } : item));

export const removeNotification = (list, id) => list.filter((item) => item.id !== id);

/** Human-friendly relative date: "Just now", "12 min ago", "3 h ago", "Yesterday", then a short date. */
export function formatNotificationTime(iso, now = Date.now()) {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const minutes = Math.floor((now - then) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const date = new Date(then);
  const today = new Date(now);
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(today) - startOfDay(date)) / 86400000);
  if (days === 1) return "Yesterday";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(date.getFullYear() !== today.getFullYear() ? { year: "numeric" } : {}) });
}
