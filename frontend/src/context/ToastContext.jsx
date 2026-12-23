import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

/**
 * Centralized notification system (TP5). One single toast queue shared by every page:
 *
 *   const { showToast } = useToast();
 *   showToast("Operation successful", "success");
 *
 * Types: success (green) · error (red) · warning (yellow) · info (blue).
 * Each toast auto-dismisses after ~3.5 s, can be closed manually, and leaves with an exit animation.
 * (Temporary messages only. Persistent alerts live in NotificationContext.)
 */
const ToastContext = createContext(null);
export const useToast = () => useContext(ToastContext);

export const TOAST_TYPES = ["success", "error", "warning", "info"];
const DEFAULT_DURATION = 3500; // TP5: 3 to 4 seconds
const MAX_VISIBLE = 4; // beyond this, the oldest toast leaves first
export const EXIT_MS = 220; // must match the exit animation length in ui.css

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);
  const timers = useRef(new Map()); // auto-dismiss timers
  const exits = useRef(new Map()); // removal timers, after the exit animation

  const removeNow = useCallback((id) => {
    setToasts((list) => list.filter((toast) => toast.id !== id));
    exits.current.delete(id);
  }, []);

  // Marks a toast as leaving (plays the exit animation), then removes it. Safe to call twice.
  const dismiss = useCallback((id) => {
    if (timers.current.has(id)) {
      clearTimeout(timers.current.get(id));
      timers.current.delete(id);
    }
    if (exits.current.has(id)) return;
    setToasts((list) => list.map((toast) => (toast.id === id ? { ...toast, leaving: true } : toast)));
    exits.current.set(id, window.setTimeout(() => removeNow(id), EXIT_MS));
  }, [removeNow]);

  // Only the toasts visible right now leave, so one added during the exit animation stays.
  const dismissAll = useCallback(() => toasts.forEach((toast) => dismiss(toast.id)), [toasts, dismiss]);

  const showToast = useCallback(
    (message, type = "info", duration = DEFAULT_DURATION) => {
      const text = typeof message === "string" ? message : message?.message || String(message ?? "");
      const kind = TOAST_TYPES.includes(type) ? type : "info";
      const id = ++nextId.current;
      setToasts((list) => [...list.slice(-(MAX_VISIBLE - 1)), { id, text, type: kind, leaving: false }]);
      timers.current.set(id, window.setTimeout(() => dismiss(id), Math.max(1500, duration)));
      return id;
    },
    [dismiss],
  );

  // Never keep a pending timer alive when unmounting.
  useEffect(() => () => {
    timers.current.forEach((timer) => clearTimeout(timer));
    exits.current.forEach((timer) => clearTimeout(timer));
  }, []);

  useEffect(() => {
    const handleActivityLogFailure = () => showToast("The action completed, but could not be recorded in the activity log.", "warning", 6000);
    window.addEventListener("app:activity-log-write-failed", handleActivityLogFailure);
    return () => window.removeEventListener("app:activity-log-write-failed", handleActivityLogFailure);
  }, [showToast]);

  const value = useMemo(
    () => ({ toasts, showToast, dismiss, dismissAll }),
    [toasts, showToast, dismiss, dismissAll],
  );
  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}
