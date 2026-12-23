import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Button from "./Button";

/** Accessible confirmation modal (replaces window.confirm). Closes on Escape or backdrop click. */
export default function ConfirmDialog({ open, title, message, confirmLabel = "Confirm", danger = false, busy = false, error, onConfirm, onCancel }) {
  const cancelRef = useRef(null);
  const cancelFn = useRef(onCancel);
  cancelFn.current = onCancel; // always the latest handler, without re-running the effect below
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && !busy && cancelFn.current();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cancelRef.current?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, busy]);
  if (!open) return null;
  return createPortal(
    <div className="modal" onMouseDown={(e) => e.target === e.currentTarget && !busy && onCancel()}>
      <div className="modal__panel" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
        <h2 id="dlg-title">{title}</h2>
        <p>{message}</p>
        {error && <p className="field__msg field__msg--error" role="alert">{error}</p>}
        <div className="modal__actions">
          <button ref={cancelRef} type="button" className="btn btn--secondary" onClick={onCancel} disabled={busy}>Cancel</button>
          <Button variant={danger ? "danger" : "primary"} loading={busy} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
