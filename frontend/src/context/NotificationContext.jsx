import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastContext";
import { isAdmin } from "../utils/adminAccess";
import { seedNotificationsFor } from "../data/notifications";
import { acceptGroupInvitation, declineGroupInvitation, subscribeGroupInvitations } from "../services/groupService";
import {
  addNotification, createNotification, loadNotifications, markAllNotificationsRead, markNotificationRead,
  removeNotification, roleFor, saveNotifications, visibleNotifications,
} from "../utils/notifications";

/**
 * TP5 persistent Notification Center (distinct from the temporary toasts).
 *
 *   const { notifications, unreadCount, markRead, markAllRead, remove, notify } = useNotifications();
 *   notify({ title: "Meal added", message: "…", type: "success" });                 // the current user
 *   notify({ audience: "admin", title: "New meal added", message: "…", type: "success" }); // every admin
 *
 * Only the notifications for the signed-in account and its role are returned. Storage is per
 * account in localStorage (no Firebase, per TP5). For TP6, only the load/save helpers in
 * utils/notifications.js need to change to read and write a backend collection.
 */
const NotificationContext = createContext(null);
export const useNotifications = () => useContext(NotificationContext);

export function NotificationProvider({ children }) {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const uid = user?.uid ?? null;
  const role = roleFor(isAdmin(user, profile));
  const [store, setStore] = useState({ uid: null, list: [] });
  const [groupInvitations, setGroupInvitations] = useState([]);
  const [respondingInvitationId, setRespondingInvitationId] = useState("");

  useEffect(() => {
    if (!uid || !user?.emailVerified) {
      setGroupInvitations([]);
      return undefined;
    }
    return subscribeGroupInvitations(uid, setGroupInvitations, (error) => {
      console.error("Could not load group invitations:", error);
      showToast("Could not load group invitations. Check your connection and Firestore rules.", "error");
    });
  }, [uid, user?.emailVerified, showToast]);

  // Load (or seed on first visit) the list of the account that just signed in.
  useEffect(() => {
    if (!uid) {
      setStore({ uid: null, list: [] });
      return;
    }
    const saved = loadNotifications(uid);
    setStore({ uid, list: saved ?? seedNotificationsFor(uid) });
  }, [uid]);

  // Persist every change for the current account.
  useEffect(() => {
    if (store.uid) saveNotifications(store.uid, store.list);
  }, [store]);

  const scope = useMemo(() => ({ uid, role }), [uid, role]);
  const notifications = useMemo(
    () => (uid && store.uid === uid ? visibleNotifications(store.list, scope) : []),
    [store, uid, scope],
  );
  const unreadCount = notifications.filter((item) => !item.isRead).length + groupInvitations.length;

  const markRead = useCallback((id) => setStore((prev) => ({ ...prev, list: markNotificationRead(prev.list, id) })), []);
  const markAllRead = useCallback(() => setStore((prev) => ({ ...prev, list: markAllNotificationsRead(prev.list, scope) })), [scope]);
  const remove = useCallback((id) => setStore((prev) => ({ ...prev, list: removeNotification(prev.list, id) })), []);

  const notify = useCallback(({ audience = "self", title, message, type, dedupeKey }) => {
    if (!uid) return;
    const item = audience === "admin"
      ? createNotification({ userId: null, role: "admin", title, message, type, dedupeKey })
      : createNotification({ userId: uid, role, title, message, type, dedupeKey });
    const popupText = title ? `${title}: ${message || ""}`.trim().replace(/:\s*$/, "") : (message || "");
    showToast(popupText, item.type);
    setStore((prev) => {
      if (prev.uid !== uid) return prev;
      return { ...prev, list: addNotification(prev.list, item) };
    });
  }, [uid, role, showToast]);

  const respondToGroupInvitation = useCallback(async (invitationId, decision) => {
    const invitation = groupInvitations.find((item) => item.id === invitationId);
    if (!invitation || respondingInvitationId) return;
    setRespondingInvitationId(invitationId);
    try {
      if (decision === "accept") {
        await acceptGroupInvitation(invitationId);
        showToast(`You joined ${invitation.groupName}.`, "success");
      } else {
        await declineGroupInvitation(invitationId);
        showToast(`Invitation to ${invitation.groupName} declined.`, "info");
      }
    } catch (error) {
      console.error(`Could not ${decision} group invitation:`, error);
      showToast(error.message || "Could not respond to this invitation.", "error");
    } finally {
      setRespondingInvitationId("");
    }
  }, [groupInvitations, respondingInvitationId, showToast]);

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      role,
      markRead,
      markAllRead,
      remove,
      notify,
      groupInvitations,
      respondingInvitationId,
      respondToGroupInvitation,
    }),
    [notifications, unreadCount, role, markRead, markAllRead, remove, notify, groupInvitations, respondingInvitationId, respondToGroupInvitation],
  );
  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}
