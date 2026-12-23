import { useCallback, useEffect, useState } from "react";
import { getAdminDashboardData } from "../services/adminDashboardService";

export default function useAdminDashboardData() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getAdminDashboardData()
      .then((result) => { if (active) setData(result); })
      .catch((requestError) => {
        if (!active) return;
        setError(requestError.code === "permission-denied"
          ? "Firestore denied admin data access. Publish the updated firestore.rules to your Firebase project, then retry."
          : requestError.message || "Could not load dashboard data.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]);

  const retry = useCallback(() => setAttempt((current) => current + 1), []);
  return { data, loading, error, retry };
}
