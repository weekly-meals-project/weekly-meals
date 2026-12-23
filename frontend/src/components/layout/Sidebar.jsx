import { createContext, useContext, useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { Link } from "../../router";
import Icon from "../ui/Icon";
import { isAdmin } from "../../utils/adminAccess";

/**
 * Member side navigation (TP5 - Navigation). App pages for signed-in members.
 * The member navigation shared by app pages. The group page remains a placeholder.
 */
export const MEMBER_LINKS = [
  { to: "/", label: "Dashboard", icon: "home" },
  { to: "/calendar", label: "Weekly menu", icon: "calendar" },
  { to: "/my-meals", label: "Meals", icon: "heart" },
  { to: "/history", label: "History", icon: "clock" },
  { to: "/shopping-list", label: "Shopping list", icon: "cart" },
  { to: "/group", label: "My group", icon: "users" },
];

// Paths where the member sidebar is shown (signed-in member on an app page).
export const MEMBER_SHELL_PATHS = ["/", "/my-meals", "/calendar", "/history", "/shopping-list", "/group", "/profile"];

// Single source of truth for "is the member sidebar visible here", reused by App.jsx for the layout.
export const isMemberShell = (user, path) => Boolean(user) && !isAdmin(user) && MEMBER_SHELL_PATHS.includes(path);

export const SidebarContext = createContext(null);
export const useSidebar = () => useContext(SidebarContext);

/** One shared open/close state for the sidebar, consumed by the Navbar burger and the Sidebar itself. */
export function SidebarProvider({ path, children }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const hasSidebar = isMemberShell(user, path);

  useEffect(() => setOpen(false), [path]); // close the drawer after navigating

  return (
    <SidebarContext.Provider value={{ hasSidebar, open, toggle: () => setOpen((o) => !o), close: () => setOpen(false) }}>
      {hasSidebar ? (
        <div className={`shell__scrim${open ? " is-open" : ""}`} onClick={() => setOpen(false)} aria-hidden="true" />
      ) : null}
      {children}
    </SidebarContext.Provider>
  );
}

export function Sidebar() {
  const { path, hasSidebar, open, close } = useSidebar();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);
  if (!hasSidebar) return null;

  return (
    <aside id="app-sidebar" className={`sidebar${open ? " is-open" : ""}`}>
      <nav className="sidebar__nav" aria-label="Member sections">
        {MEMBER_LINKS.map(({ to, label, icon }) => (
          <Link key={to} to={to} className={`sidebar__item${path === to ? " is-active" : ""}`} aria-current={path === to ? "page" : undefined} onClick={close}>
            <Icon name={icon} size={18} /> {label}
          </Link>
        ))}
      </nav>
      <p className="sidebar__foot">Navigation shared by every member page.</p>
    </aside>
  );
}
