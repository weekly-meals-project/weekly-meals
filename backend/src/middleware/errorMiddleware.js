import { HttpError } from "../utils/httpError.js";

export const notFound = (_req, _res, next) => next(new HttpError(404, "Route not found."));

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err.code === 8 || err.code === "RESOURCE_EXHAUSTED") {
    console.error("Firestore quota or rate limit exceeded:", err);
    return res.status(503).json({
      error: "Firestore quota or rate limit exceeded. Check your Firebase project usage and try again.",
    });
  }
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? "Internal server error." : err.message });
}
