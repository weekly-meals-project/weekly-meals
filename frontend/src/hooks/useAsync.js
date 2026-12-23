import { useCallback, useRef, useState } from "react";
import { useToast } from "../context/ToastContext";
import { errorMessage } from "../services/authService";

/** Runs an async action with busy/error state and ignores re-entrant calls (prevents double submits). */
export default function useAsync() {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);
  const run = useCallback(async (fn) => {
    if (running.current) return undefined;
    running.current = true; setBusy(true); setError("");
    try { return await fn(); }
    catch (e) {
      console.error(e);
      const message = errorMessage(e) || "Something went wrong. Please try again.";
      setError(message);
      showToast(message, "error");
      return undefined;
    } // the console shows the exact Firebase error code
    finally { running.current = false; setBusy(false); }
  }, [showToast]);
  return { busy, error, setError, run };
}
