// Firebase Admin SDK, initialised once. Credentials come only from environment variables.
import admin from "firebase-admin";
import { env } from "./env.js";

const { projectId, clientEmail, privateKey } = env.firebase;
if (!admin.apps.length) {
  if (projectId && clientEmail && privateKey) {
    admin.initializeApp({ credential: admin.credential.cert({ projectId, clientEmail, privateKey }) });
  } else {
    // Falls back to GOOGLE_APPLICATION_CREDENTIALS if set; otherwise Firestore calls will fail with a clear error.
    console.warn("Firebase Admin credentials are not set in backend/.env (see .env.example).");
    admin.initializeApp(projectId ? { projectId } : undefined);
  }
}

export const adminAuth = admin.auth();
export const db = admin.firestore();
