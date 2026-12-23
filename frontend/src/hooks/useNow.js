import { useEffect, useState } from "react";

/** Re-renders every `ms` milliseconds and returns Date.now(); used for countdowns. */
export default function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}
