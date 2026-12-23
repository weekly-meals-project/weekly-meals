// Calls to the Express backend. The Firebase ID token of the signed-in user is sent as a Bearer token.
import { auth } from "../firebase";

const BASE_URL = (import.meta.env.VITE_API_URL || "http://localhost:5055/api").replace(/\/$/, "");
const REQUEST_TIMEOUT_MS = 30000;

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "ApiError";
    this.status = status; // 0 = the server could not be reached
  }
}

export async function apiRequest(path, { method = "GET", body, timeoutMs = REQUEST_TIMEOUT_MS } = {}) {
  if (!BASE_URL) throw new ApiError(0, "VITE_API_URL is not set (frontend/.env).");
  const currentUser = auth?.currentUser;
  const controller = new AbortController();
  let timeout;
  const request = (token) => fetch(`${BASE_URL}${path}`, {
        method,
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
  try {
    const operation = (async () => {
      let token = await currentUser?.getIdToken();
      let res = await request(token);
      if (res.status === 401 && currentUser) {
        token = await currentUser.getIdToken(true);
        res = await request(token);
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(res.status, data.error || "Request failed.");
      return data;
    })();
    const timeoutRequest = new Promise((_, reject) => {
      timeout = window.setTimeout(() => {
        controller.abort();
        reject(new ApiError(0, "The server took too long to respond. Please try again."));
      }, timeoutMs);
    });
    return await Promise.race([operation, timeoutRequest]);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(0, "Cannot reach the server.");
  } finally {
    window.clearTimeout(timeout);
  }
}
