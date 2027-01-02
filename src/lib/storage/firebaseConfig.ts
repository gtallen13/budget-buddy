import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";
import {
  browserLocalPersistence,
  getAuth,
  initializeAuth,
  type Auth,
} from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { isNativeApp } from "@/lib/mobile/capacitor";

function cleanEnv(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const cleaned = value.trim().replace(/^["']|["']$/g, "").trim();
  return cleaned || undefined;
}

const firebaseConfig = {
  apiKey: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_API_KEY),
  authDomain: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN),
  projectId: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID),
  storageBucket: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET),
  messagingSenderId: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID),
  appId: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_APP_ID),
};

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId
  );
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;
let appCheckInitialized = false;

export function getFirebaseServices(): {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
} | null {
  if (!isFirebaseConfigured()) return null;
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    if (isNativeApp()) {
      // Avoid IndexedDB persistence hangs inside iOS WKWebView
      try {
        cachedAuth = initializeAuth(cachedApp, {
          persistence: browserLocalPersistence,
        });
      } catch {
        cachedAuth = getAuth(cachedApp);
      }
    } else {
      cachedAuth = getAuth(cachedApp);
    }
    cachedDb = getFirestore(cachedApp);
  }

  const recaptchaSiteKey = cleanEnv(process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY);
  if (
    !appCheckInitialized &&
    typeof window !== "undefined" &&
    !isNativeApp() &&
    recaptchaSiteKey
  ) {
    try {
      initializeAppCheck(cachedApp, {
        provider: new ReCaptchaV3Provider(recaptchaSiteKey),
        isTokenAutoRefreshEnabled: true,
      });
      appCheckInitialized = true;
    } catch {
      // Ignore App Check errors during local development
    }
  }

  return { app: cachedApp, auth: cachedAuth!, db: cachedDb! };
}
