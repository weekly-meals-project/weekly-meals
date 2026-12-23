import { isProfileComplete } from "./profile";
import { isAdmin } from "./adminAccess";

// The step a SIGNED-IN visitor must finish before using the app. One answer per state, so redirects can never loop.
//  null -> free to use the app · "loading" / "error" -> shown in place · otherwise a path to redirect to
export function requiredStep({ verified, profile, profileError }) {
  if (!verified) return "/verify-email";
  if (profileError) return "error";
  if (profile === undefined) return "loading";
  return isProfileComplete(profile) ? null : "/complete-profile";
}

// Returns the path to redirect to, "loading"/"error"/"forbidden" to show a status screen, or null to render the page.
export function guardRedirect({ path, user, verified, profile, profileError }) {
  if (!user) return ["/verify-email", "/complete-profile", "/profile", "/my-meals", "/calendar", "/history", "/shopping-list", "/group", "/admin"].includes(path) ? "/login" : null;
  if (path === "/forgot-password") return null;
  const step = requiredStep({ verified, profile, profileError });
  if (step === "loading" || step === "error") return step;
  if (step) return path === step ? null : step;
  // TP5 - 403: an admin route opened by a member shows the Forbidden screen instead of a silent redirect.
  if (path === "/admin" && !isAdmin(user, profile)) return "forbidden";
  if (isAdmin(user, profile) && ["/my-meals", "/calendar", "/history", "/shopping-list", "/group"].includes(path)) return "/admin";
  return ["/login", "/signup", "/verify-email", "/complete-profile"].includes(path) ? "/" : null;
}
