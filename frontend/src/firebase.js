// Central Firebase configuration. Values come from .env (see .env.example), never hardcoded.
import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from "firebase/firestore";

const env = import.meta.env;
const required = [
  ["VITE_FIREBASE_API_KEY", env.VITE_FIREBASE_API_KEY],
  ["VITE_FIREBASE_AUTH_DOMAIN", env.VITE_FIREBASE_AUTH_DOMAIN],
  ["VITE_FIREBASE_PROJECT_ID", env.VITE_FIREBASE_PROJECT_ID],
  ["VITE_FIREBASE_APP_ID", env.VITE_FIREBASE_APP_ID],
];
const missing = required.filter(([, value]) => !value).map(([name]) => name);

export const firebaseConfigError = missing.length
  ? `Missing frontend environment variables: ${missing.join(", ")}`
  : null;

let app = null;
let auth = null;
let db = null;
let googleProvider = null;

if (!firebaseConfigError) {
  app = initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  });

  auth = getAuth(app);
  try {
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch (error) {
    // The app can be hot-reloaded after Firestore was already initialized.
    db = getFirestore(app);
  }
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: "select_account" });
}

export { auth, db, googleProvider };
