import { useEffect, useState } from "react";
import logo from "../../assets/logo.png";
import { useAuth } from "../../context/AuthContext";
import { Link, useRouter } from "../../router";
import { profileName } from "../../utils/profile";
import { isAdmin } from "../../utils/adminAccess";
import { logout } from "../../services/authService";
import { useSidebar } from "./Sidebar";
import Icon from "../ui/Icon";
import { useToast } from "../../context/ToastContext";
import NotificationBell from "../notifications/NotificationBell";

export const NAV_LINKS = [
  { to: "/", label: "Home", icon: "home" },
  { to: "/my-meals", label: "My Meals", icon: "utensils" },
  { to: "/calendar", label: "Calendar", icon: "calendar" },
  { to: "/about", label: "About", icon: "info" },
];

// Public pages where the bar floats over the background photo (glass effect) for visitors.
const GLASS_PATHS = ["/", "/login", "/signup", "/forgot-password"];

export const navLinksFor = (user, profile) =>
  isAdmin(user, profile) ? NAV_LINKS.filter(({ to }) => to !== "/my-meals" && to !== "/calendar") : NAV_LINKS;

export default function Navbar() {
  const { path, go } = useRouter();
  const { user, profile } = useAuth();
  const shell = useSidebar();
  const { showToast } = useToast();
  const memberSidebar = Boolean(shell?.hasSidebar);
  const [open, setOpen] = useState(false); // legacy mobile sheet (public pages & admin)
  const [loggingOut, setLoggingOut] = useState(false);
  const [theme, setTheme] = useState(() => {
    const saved = window.localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") return saved;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    window.localStorage.setItem("theme", theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#111827" : "#faf7f1");
  }, [theme]);
  useEffect(() => { setOpen(false); }, [path]); // close menus after navigating
  const signOut = async () => {
    setLoggingOut(true);
    try {
      await logout();
      showToast("You have been logged out. See you soon!", "success");
      go("/login", { replace: true });
    } catch (error) {
      showToast(error.message || "Could not log out. Please try again.", "error");
    } finally {
      setLoggingOut(false);
    }
  };

  const initial = (profileName(profile) || user?.displayName || "?").charAt(0).toUpperCase();
  const accountActive = path === "/profile";
  const glass = !user && GLASS_PATHS.includes(path.split("#")[0]);
  const links = navLinksFor(user, profile).map(({ to, label, icon }) => (
    <Link key={to} to={to} className={`nav__link${path === to ? " is-active" : ""}`} aria-current={path === to ? "page" : undefined}>
      {icon && <Icon name={icon} size={16} />}{label}
    </Link>
  ));
  const adminLink = isAdmin(user, profile) ? (
    <Link to="/admin" className={`nav__link nav__link--admin${path === "/admin" ? " is-active" : ""}`} aria-current={path === "/admin" ? "page" : undefined}><Icon name="gear" size={14} /> Admin</Link>
  ) : null;

  return (
    <header className={`nav${glass ? " nav--glass" : ""}`}>
      <div className="nav__bar container">
        <Link to="/" className="nav__brand" aria-label="My Weekly Meals, home"><img src={logo} alt="" /></Link>
        {!memberSidebar && <nav className="nav__links" aria-label="Main">{links}{adminLink}</nav>}
        <div className="nav__actions">
          {user && <NotificationBell />}
          <button
            type="button"
            className="nav__theme"
            onClick={() => {
              const next = theme === "dark" ? "light" : "dark";
              document.documentElement.classList.add("theme-transition");
              window.setTimeout(() => document.documentElement.classList.remove("theme-transition"), 450);
              setTheme(next);
            }}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            aria-pressed={theme === "dark"}
          >
            <span className="nav__theme-track" aria-hidden="true">
              <span className="nav__theme-icon nav__theme-icon--sun"><Icon name="sun" size={13} /></span>
              <span className="nav__theme-icon nav__theme-icon--moon"><Icon name="moon" size={13} /></span>
              <span className="nav__theme-thumb" />
            </span>
          </button>
          {user ? (
            <>
              <Link to="/profile" className={`nav__avatar${accountActive ? " is-active" : ""}`} aria-label="My profile" aria-current={accountActive ? "page" : undefined}>
                {(profile?.photoURL || user.photoURL) ? <img src={profile?.photoURL || user.photoURL} alt="" referrerPolicy="no-referrer" /> : initial}
              </Link>
              <button type="button" className="nav__logout" onClick={signOut} disabled={loggingOut} aria-busy={loggingOut || undefined}>
                <Icon name="logout" size={16} /> <span>Log out</span>
              </button>
            </>
          ) : (
            <>
              <Link to="/signup" className="btn btn--secondary nav__cta"><Icon name="userPlus" size={16} /> Sign up</Link>
              <Link to="/login" className="btn btn--primary nav__login"><Icon name="login" size={16} /> Log in</Link>
            </>
          )}
          <button
            type="button"
            className="nav__burger"
            onClick={() => (memberSidebar && shell ? shell.toggle() : setOpen((o) => !o))}
            aria-expanded={memberSidebar ? Boolean(shell?.open) : open}
            aria-controls={memberSidebar ? "app-sidebar" : "mobile-menu"}
            aria-label={memberSidebar ? (shell?.open ? "Close menu" : "Open menu") : (open ? "Close menu" : "Open menu")}
          >
            <Icon name={memberSidebar && shell?.open ? "close" : open ? "close" : "menu"} size={22} />
          </button>
        </div>
      </div>
      {!memberSidebar && (
        <div id="mobile-menu" className={`nav__sheet${open ? " is-open" : ""}`}>
          <nav className="container" aria-label="Mobile">
            {links}
            {adminLink}
            {!user && <Link to="/login" className="nav__link">Log in</Link>}
          </nav>
        </div>
      )}
    </header>
  );
}
