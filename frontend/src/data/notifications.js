// TP5 - Fake data for the Notification Center. Two separate datasets (member and admin).
// Timestamps are relative to "now" so the demo always looks recent. Each account gets its own
// copy, keyed by its uid, so nobody sees another user's list (see context/NotificationContext.jsx).
import { createNotification } from "../utils/notifications.js";

const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60000);

/** Notifications for a member account (userId = that member). */
export function memberNotificationSeed(uid) {
  return [
    { title: "Menu updated", message: "Your weekly menu was updated.", type: "success", createdAt: minutesAgo(12), dedupeKey: "weekly-menu" },
    { title: "Menu shared", message: "Your read-only share link is ready to send.", type: "info", createdAt: minutesAgo(180), dedupeKey: "menu-shared" },
    { title: "Empty slots this week", message: "Some meals are still missing in your weekly menu.", type: "warning", createdAt: minutesAgo(330) },
    { title: "Shopping list updated", message: "Your shopping list for this week was updated.", type: "success", createdAt: minutesAgo(60 * 26), isRead: true },
    { title: "Meal added", message: "“Chorba frik” was added to your meals.", type: "info", createdAt: minutesAgo(60 * 50), isRead: true },
  ].map((item) => createNotification({ userId: uid, role: "member", ...item }));
}

/** Notifications for administrators (role-wide, userId = null). Visible to admin accounts only. */
export function adminNotificationSeed() {
  return [
    { title: "New user registered", message: "A new member just created an account.", type: "info", createdAt: minutesAgo(5) },
    { title: "New meal added", message: "“Couscous royal” was added to the meals catalogue.", type: "success", createdAt: minutesAgo(40) },
    { title: "Meal modified", message: "“Shakshouka” was updated.", type: "info", createdAt: minutesAgo(120), isRead: true },
    { title: "Meal deleted", message: "“Tajine zitoune” was removed from the catalogue.", type: "warning", createdAt: minutesAgo(60 * 5), isRead: true },
    { title: "Category updated", message: "The “Vegetarian” category was renamed.", type: "info", createdAt: minutesAgo(60 * 28), isRead: true },
    { title: "Application activity", message: "47 weekly menus were generated today.", type: "info", createdAt: minutesAgo(60 * 3) },
  ].map((item) => createNotification({ userId: null, role: "admin", ...item }));
}

/** First-visit list for one account: both datasets, filtered by role at display time. */
export const seedNotificationsFor = (uid) => [...memberNotificationSeed(uid), ...adminNotificationSeed()];
