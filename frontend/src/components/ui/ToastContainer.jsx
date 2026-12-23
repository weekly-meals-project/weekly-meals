import ToastItem from "./ToastItem";
import { useToast } from "../../context/ToastContext";

/**
 * Renders the shared toast queue at a fixed position (top-right, below the navbar).
 * Reuses the existing Alert styles for the four states (green / red / yellow / blue)
 * and adds a manual close button on top of the automatic dismissal.
 */
export default function ToastContainer() {
  const { toasts, dismiss, dismissAll } = useToast();
  const visible = toasts.filter((toast) => !toast.leaving);
  if (!toasts.length) return null;

  return (
    <div className="toasts" aria-live="polite" aria-label="Notifications">
      {visible.length > 1 && (
        <div className="toasts__head">
          <span>{visible.length} notifications</span>
          <button type="button" className="toasts__clear" onClick={dismissAll}>Close all</button>
        </div>
      )}
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />
      ))}
    </div>
  );
}
