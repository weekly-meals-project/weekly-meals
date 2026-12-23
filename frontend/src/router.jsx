// Tiny history-based router (no extra dependency): path state, navigation and <Link>.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const RouterContext = createContext(null);
export const useRouter = () => useContext(RouterContext);
const currentPath = () => window.location.pathname + window.location.hash;

export function RouterProvider({ children }) {
  const [path, setPath] = useState(currentPath);
  useEffect(() => {
    const onPop = () => setPath(currentPath());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const go = useCallback((to, opts) => {
    window.history[opts?.replace ? "replaceState" : "pushState"]({}, "", to);
    setPath(to);
  }, []);
  const back = useCallback(() => window.history.back(), []);
  return <RouterContext.Provider value={useMemo(() => ({ path, go, back }), [path, go, back])}>{children}</RouterContext.Provider>;
}

export function Link({ to, onClick, children, ...rest }) {
  const { go } = useRouter();
  const handle = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // let the browser open new tabs
    e.preventDefault();
    onClick?.(e);
    go(to);
  };
  return <a href={to} onClick={handle} {...rest}>{children}</a>;
}
