import { adminAuth, db } from "../config/firebaseAdmin.js";
import { HttpError, asyncHandler } from "../utils/httpError.js";

const BOOTSTRAP_ADMIN_EMAIL = "adminmyweeklymeals@gmail.com";

// Verifies the Firebase ID token sent as "Authorization: Bearer <token>" and exposes req.user.
// Same rule as the Firestore rules: only users with a verified email may use private data.
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const match = /^\s*Bearer\s+(.+?)\s*$/i.exec(req.headers.authorization || "");
  if (!match) throw new HttpError(401, "Missing authentication token.");
  let decoded;
  try { decoded = await adminAuth.verifyIdToken(match[1]); }
  catch { throw new HttpError(401, "Invalid or expired token."); }
  if (!decoded.email_verified) throw new HttpError(403, "Verify your email first.");
  req.user = { uid: decoded.uid, email: decoded.email };
  next();
});

export const requireAdmin = asyncHandler(async (req, _res, next) => {
  const bootstrapAdmin = String(req.user.email || "").toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
  const profile = bootstrapAdmin ? null : await db.collection("users").doc(req.user.uid).get();
  if (!bootstrapAdmin && profile?.data()?.role !== "admin") {
    throw new HttpError(403, "Administrator access is required.");
  }
  next();
});
