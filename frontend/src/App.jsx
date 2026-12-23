import { Component, useEffect, useState } from "react";
import Footer from "./components/layout/Footer";
import Navbar from "./components/layout/Navbar";
import Breadcrumbs from "./components/layout/Breadcrumbs";
import { Sidebar, SidebarProvider, isMemberShell, MEMBER_LINKS } from "./components/layout/Sidebar";
import { ConfigError, PageLoader, ProfileError } from "./components/layout/PageStatus";
import { useAuth } from "./context/AuthContext";
import AuthPage from "./pages/AuthPage";
import CompleteProfile from "./pages/CompleteProfile";
import ForgotPassword from "./pages/ForgotPassword";
import Home from "./pages/Home";
import Admin from "./pages/Admin";
import MyMeals from "./pages/MyMeals";
import Profile from "./pages/Profile";
import VerifyEmail from "./pages/VerifyEmail";
import Calendar from "./pages/Calendar";
import About from "./pages/About";
import SharedCalendar from "./pages/SharedCalendar";
import ShoppingList from "./pages/ShoppingList";
import MealHistory from "./pages/MealHistory";
import Group from "./pages/Group";
import { NotFound, Forbidden } from "./pages/SystemPages";
import AppErrorBoundary from "./components/layout/AppErrorBoundary";
import ToastContainer from "./components/ui/ToastContainer";
import { ToastProvider } from "./context/ToastContext";
import { NotificationProvider } from "./context/NotificationContext";
import { useRouter } from "./router";
import { guardRedirect } from "./utils/accessRules";
import { firebaseConfigError } from "./firebase";
import { logout } from "./services/authService";
import { endSession, isSessionExpired, flagSessionExpired } from "./utils/session";

// Breadcrumb titles derived from the member navigation (single source of truth in Sidebar.jsx).
const PAGE_TITLES = {
  ...Object.fromEntries(MEMBER_LINKS.map(({ to, label }) => [to, label])),
  "/profile": "My profile",
  "/about": "About",
};

const PAGES = {
  "/": Home, "/login": AuthPage, "/signup": AuthPage, "/forgot-password": ForgotPassword,
  "/verify-email": VerifyEmail, "/complete-profile": CompleteProfile, "/profile": Profile,
  "/my-meals": MyMeals,
  "/calendar": Calendar,
  "/shared-calendar": SharedCalendar,
  "/about": About,
  "/admin": Admin,
  "/history": MealHistory,
  "/shopping-list": ShoppingList,
  "/group": Group,
};

class AdminErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Admin page crashed:", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <main className="admin-crash container" role="alert">
          <section className="card admin-crash__panel">
            <h1 className="card__title">The admin page couldn’t load</h1>
            <p className="card__sub">Reload the page. If the problem continues, share the error details below.</p>
            <details>
              <summary>Error details</summary>
              <pre>{this.state.error.message || String(this.state.error)}</pre>
            </details>
            <button type="button" className="btn btn--secondary" onClick={() => window.location.reload()}>Reload page</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const { path, go } = useRouter();
  const { user, profile, profileError, verified, loading } = useAuth();
  const [route, hash] = path.split("#");
  const page = PAGES[route] ? route : "/404"; // TP5: unknown routes get a real 404, no silent fallback
  const Page = PAGES[page] ?? NotFound;

  // TP5 - Simulated session expiration: checked on every route change (and on first load).
  const [expiring, setExpiring] = useState(false); // brief loader while Firebase confirms the sign-out
  useEffect(() => {
    if (!user) { setExpiring(false); return undefined; } // signed out: reset
    if (!isSessionExpired()) return undefined; // route change without expiry: nothing to do
    let active = true;
    endSession(); // 1) clear the simulated token first, so this branch can never re-trigger (no loop)
    flagSessionExpired(); // 2) one-shot message for the login page ("Votre session a expiré")
    setExpiring(true); // 3) hold the current route on a loader instead of risking a guard ping-pong
    (async () => {
      try {
        // A stuck signOut (network incident, unreachable Firebase) must not freeze the UI:
        // degrade gracefully after a short grace period and let the user sign in again.
        await Promise.race([logout(), new Promise((resolve) => setTimeout(resolve, 4000))]);
      } catch { /* the simulated token is already gone */ }
      if (!active) return; // a navigation or sign-in happened meanwhile
      go("/login", { replace: true }); // 4) user is signed out now: the guard accepts /login (no bounce)
    })();
    return () => { active = false; };
  }, [user, loading, path, go]);

  // Route guard: signed-in users must verify their email, then have a name (see utils/accessRules.js).
  const decision = expiring
    ? "loading"
    : firebaseConfigError ? "config" : loading ? "loading" : guardRedirect({ path: page, user, verified, profile, profileError });
  const redirect = decision && !["loading", "error", "config", "forbidden"].includes(decision) ? decision : null;
  useEffect(() => { if (redirect) go(redirect, { replace: true }); }, [redirect, go]);

  // Scroll to the #anchor when there is one, otherwise to the top of the new page.
  // /login and /signup share one page: switching between them must not jump back to the top.
  const scrollKey = route === "/signup" ? "/login" : route;
  useEffect(() => {
    if (hash) requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
    else window.scrollTo(0, 0);
  }, [scrollKey, hash]);

  const status = decision === "config"
    ? <ConfigError />
    : decision === "error"
      ? <ProfileError />
      : decision === "forbidden"
        ? <Forbidden /> // TP5 - 403
        : decision
          ? <PageLoader />
          : page === "/admin"
            ? <AdminErrorBoundary><Page /></AdminErrorBoundary>
            : <Page />;
  const key = decision ? `status-${decision}` : page === "/signup" ? "/login" : page; // login & signup share one mounted page
  const hasSidebar = isMemberShell(user, page);
  const trail = hasSidebar
    ? page === "/" ? [{ label: PAGE_TITLES["/"] }] : [{ label: PAGE_TITLES["/"], to: "/" }, { label: PAGE_TITLES[page] }]
    : null;
  return (
    <AppErrorBoundary key={page}> {/* TP5 - global 500 boundary; key resets it on navigation */}
    <ToastProvider>
      <NotificationProvider>
      <SidebarProvider path={page}>
        <div className="app">
          <Navbar />
          {trail && <Breadcrumbs trail={trail} />}
          <div className={`app__body${hasSidebar ? " app__body--shell" : ""}`}>
            {hasSidebar && <Sidebar />}
            <div key={key} className="page">{status}</div>
          </div>
          <Footer />
        </div>
        <ToastContainer />
      </SidebarProvider>
      </NotificationProvider>
    </ToastProvider>
    </AppErrorBoundary>
  );
}
