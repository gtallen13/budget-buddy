import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  linkWithPopup,
  OAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { FirebaseAuthentication } from "@capacitor-firebase/authentication";
import type { Language } from "@/types/models";
import { isNativeApp } from "@/lib/mobile/capacitor";
import { getFirebaseServices } from "./firebaseConfig";
import { firebaseRepository } from "./firebaseRepository";

function makeCodedError(code: string, message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

async function getNativeGoogleCredential() {
  let result;
  try {
    result = await FirebaseAuthentication.signInWithGoogle();
  } catch (err) {
    console.error("[BudgetBuddy Auth] Native Google Sign-In error:", err);
    const errCode =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    const raw =
      err instanceof Error ? err.message : typeof err === "string" ? err : "";
    if (
      errCode === "CREDENTIAL_NOT_AVAILABLE" ||
      /no credentials available|no matching credential/i.test(raw)
    ) {
      throw makeCodedError("auth/native-no-google-account", raw || "No Google account on device");
    }
    if (
      /reauth failed|\[16\]|developer_error|default_web_client_id|resources\$notfoundexception|notfoundexception|\b10:/i.test(
        raw
      )
    ) {
      throw makeCodedError("auth/native-sha1-or-oauth-mismatch", raw || "SHA-1 or OAuth mismatch");
    }
    if (/default firebaseapp|google-services|not configured/i.test(raw)) {
      throw makeCodedError("auth/native-auth-not-configured", raw || "Native Google auth not configured");
    }
    throw err;
  }
  const idToken = result.credential?.idToken;
  if (!idToken) {
    throw makeCodedError(
      "auth/native-google-missing-token",
      "Native Google Sign-In did not return an ID token."
    );
  }
  return GoogleAuthProvider.credential(idToken);
}

async function getNativeAppleCredential() {
  let result;
  try {
    result = await FirebaseAuthentication.signInWithApple();
  } catch (err) {
    const raw =
      err instanceof Error ? err.message : typeof err === "string" ? err : "";
    if (/default firebaseapp|googleservice-info|not configured|apple/i.test(raw) && !/cancel/i.test(raw)) {
      throw makeCodedError("auth/native-auth-not-configured", raw || "Native Apple auth not configured");
    }
    throw err;
  }
  const idToken = result.credential?.idToken;
  const rawNonce = result.credential?.nonce;
  if (!idToken) {
    throw makeCodedError(
      "auth/native-apple-missing-token",
      "Native Apple Sign-In did not return an ID token."
    );
  }
  const provider = new OAuthProvider("apple.com");
  return provider.credential({
    idToken,
    rawNonce,
  });
}

export function waitForAuthUser(timeoutMs = 4000): Promise<User | null> {
  const services = getFirebaseServices();
  if (!services) return Promise.resolve(null);

  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(services.auth.currentUser);
      }
    }, timeoutMs);

    const unsub = onAuthStateChanged(services.auth, (user) => {
      unsub();
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve(user);
      }
    });
  });
}

export async function firebaseSignInWithGoogle(): Promise<User> {
  const services = getFirebaseServices();
  if (!services) throw new Error("Firebase is not configured.");
  if (isNativeApp()) {
    const credential = await getNativeGoogleCredential();
    const cred = await signInWithCredential(services.auth, credential);
    return cred.user;
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const cred = await signInWithPopup(services.auth, provider);
  return cred.user;
}

export async function firebaseSignInWithApple(): Promise<User> {
  const services = getFirebaseServices();
  if (!services) throw new Error("Firebase is not configured.");
  if (isNativeApp()) {
    const credential = await getNativeAppleCredential();
    const cred = await signInWithCredential(services.auth, credential);
    return cred.user;
  }
  const provider = new OAuthProvider("apple.com");
  provider.addScope("email");
  provider.addScope("name");
  const cred = await signInWithPopup(services.auth, provider);
  return cred.user;
}

export async function firebaseRegisterWithEmail(
  email: string,
  password: string,
  displayName?: string
): Promise<User> {
  const services = getFirebaseServices();
  if (!services) throw new Error("Firebase is not configured.");
  const cred = await createUserWithEmailAndPassword(services.auth, email.trim(), password);
  if (displayName?.trim()) {
    await updateProfile(cred.user, { displayName: displayName.trim() });
  }
  return cred.user;
}

export async function firebaseSignInWithEmail(
  email: string,
  password: string
): Promise<User> {
  const services = getFirebaseServices();
  if (!services) throw new Error("Firebase is not configured.");
  const cred = await signInWithEmailAndPassword(services.auth, email.trim(), password);
  return cred.user;
}

export async function firebaseSendPasswordReset(email: string): Promise<void> {
  const services = getFirebaseServices();
  if (!services) throw new Error("Firebase is not configured.");
  await sendPasswordResetEmail(services.auth, email.trim());
}

export async function firebaseSignInGuest(): Promise<User> {
  const services = getFirebaseServices();
  if (!services) throw new Error("Firebase is not configured.");
  const cred = await signInAnonymously(services.auth);
  return cred.user;
}

export async function firebaseUpgradeWithGoogle(): Promise<User> {
  const services = getFirebaseServices();
  if (!services) throw new Error("Firebase is not configured.");
  if (isNativeApp()) {
    const credential = await getNativeGoogleCredential();
    if (services.auth.currentUser && services.auth.currentUser.isAnonymous) {
      const cred = await linkWithCredential(services.auth.currentUser, credential);
      return cred.user;
    }
    const cred = await signInWithCredential(services.auth, credential);
    return cred.user;
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  if (services.auth.currentUser && services.auth.currentUser.isAnonymous) {
    const cred = await linkWithPopup(services.auth.currentUser, provider);
    return cred.user;
  }
  const cred = await signInWithPopup(services.auth, provider);
  return cred.user;
}

export async function firebaseUpgradeWithApple(): Promise<User> {
  const services = getFirebaseServices();
  if (!services) throw new Error("Firebase is not configured.");
  if (isNativeApp()) {
    const credential = await getNativeAppleCredential();
    if (services.auth.currentUser && services.auth.currentUser.isAnonymous) {
      const cred = await linkWithCredential(services.auth.currentUser, credential);
      return cred.user;
    }
    const cred = await signInWithCredential(services.auth, credential);
    return cred.user;
  }
  const provider = new OAuthProvider("apple.com");
  provider.addScope("email");
  provider.addScope("name");

  if (services.auth.currentUser && services.auth.currentUser.isAnonymous) {
    const cred = await linkWithPopup(services.auth.currentUser, provider);
    return cred.user;
  }
  const cred = await signInWithPopup(services.auth, provider);
  return cred.user;
}

export async function firebaseUpgradeWithEmail(
  email: string,
  password: string,
  displayName?: string
): Promise<User> {
  const services = getFirebaseServices();
  if (!services) throw new Error("Firebase is not configured.");

  if (services.auth.currentUser && services.auth.currentUser.isAnonymous) {
    const credential = EmailAuthProvider.credential(email.trim(), password);
    const cred = await linkWithCredential(services.auth.currentUser, credential);
    if (displayName?.trim()) {
      await updateProfile(cred.user, { displayName: displayName.trim() });
    }
    return cred.user;
  }
  return firebaseRegisterWithEmail(email, password, displayName);
}

export async function firebaseSignOut(): Promise<void> {
  const services = getFirebaseServices();
  if (isNativeApp()) {
    try {
      await FirebaseAuthentication.signOut();
    } catch {
      // Best-effort native sign-out
    }
  }
  if (!services) return;
  await signOut(services.auth);
}

/**
 * Deletes the authenticated Firebase user and all their Cloud Firestore data
 * using native Firebase re-authentication:
 * - Google users re-confirm via Google sheet (native) or popup (web)
 * - Apple users re-confirm via Apple sheet (native) or popup (web)
 * - Email/Password users re-confirm via their password
 * - Anonymous guests delete directly without re-authentication
 */
export async function firebaseReauthenticateAndDelete(params: {
  password?: string;
}): Promise<void> {
  const services = getFirebaseServices();
  if (!services) throw new Error("Firebase is not configured.");
  const user = services.auth.currentUser;
  if (!user) return;

  if (!user.isAnonymous) {
    const providerIds = user.providerData.map((p) => p.providerId);
    if (providerIds.includes("google.com")) {
      if (isNativeApp()) {
        const credential = await getNativeGoogleCredential();
        await reauthenticateWithCredential(user, credential);
      } else {
        const provider = new GoogleAuthProvider();
        await reauthenticateWithPopup(user, provider);
      }
    } else if (providerIds.includes("apple.com")) {
      if (isNativeApp()) {
        const credential = await getNativeAppleCredential();
        await reauthenticateWithCredential(user, credential);
      } else {
        const provider = new OAuthProvider("apple.com");
        await reauthenticateWithPopup(user, provider);
      }
    } else if (providerIds.includes("password")) {
      if (!user.email || !params.password) {
        const err = new Error("Password required") as Error & { code?: string };
        err.code = "auth/missing-password";
        throw err;
      }
      const credential = EmailAuthProvider.credential(user.email, params.password);
      await reauthenticateWithCredential(user, credential);
    }
  }

  // Delete all Firestore documents while request.auth.uid is still valid
  await firebaseRepository.deleteAllUserData(user.uid);
  // Then permanently delete the Firebase Auth account
  await deleteUser(user);
  if (isNativeApp()) {
    try {
      await FirebaseAuthentication.signOut();
    } catch {
      // Best-effort cleanup
    }
  }
}

export function getFirebaseCurrentUser(): User | null {
  return getFirebaseServices()?.auth.currentUser ?? null;
}

export function mapFirebaseAuthError(error: unknown, lang: Language): string {
  const isEs = lang === "es";
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code)
      : "";
  const message =
    error instanceof Error ? error.message : typeof error === "string" ? error : "";

  if (
    code === "auth/native-no-google-account" ||
    code === "CREDENTIAL_NOT_AVAILABLE" ||
    /no credentials available|no matching credential/i.test(message)
  ) {
    return isEs
      ? "No se encontró una cuenta de Google en este dispositivo. Inicia sesión en Google desde Ajustes de Android (o Play Store) e intenta de nuevo."
      : "No Google account found on this device. Sign into a Google account in your Android Settings (or Play Store) and try again.";
  }

  if (
    code === "auth/native-sha1-or-oauth-mismatch" ||
    /reauth failed|\[16\]|developer_error|default_web_client_id|resources\$notfoundexception/i.test(
      message
    )
  ) {
    return isEs
      ? "Falta configurar la huella SHA-1 o google-services.json para Google Sign-In. Registra el SHA-1 de esta compilación en Firebase Console y vuelve a descargar google-services.json, o usa correo y contraseña."
      : "Google Sign-In configuration mismatch (SHA-1 or google-services.json). Register this build's SHA-1 fingerprint in Firebase Console and re-download google-services.json, or sign in with Email & Password.";
  }

  if (
    code === "auth/native-auth-not-configured" ||
    code === "auth/native-google-missing-token" ||
    code === "auth/native-apple-missing-token"
  ) {
    return isEs
      ? "El inicio de sesión nativo aún no está vinculado en esta versión beta. Usa correo y contraseña o modo invitado por ahora."
      : "Native sign-in is not linked in this beta build yet. Use Email & Password or Guest mode for now.";
  }

  if (
    code === "auth/cancelled-popup-request" ||
    /canceled|cancelled|12501|ASAuthorizationErrorCanceled/i.test(message)
  ) {
    return isEs
      ? "Se cerró la ventana antes de completar la verificación."
      : "The sign-in window was closed before finishing.";
  }

  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
      return isEs
        ? "Correo o contraseña incorrectos."
        : "Incorrect email or password.";
    case "auth/missing-password":
      return isEs
        ? "Por favor ingresa tu contraseña para continuar."
        : "Please enter your password to continue.";
    case "auth/user-not-found":
      return isEs
        ? "No encontramos una cuenta con ese correo."
        : "We couldn't find an account with that email.";
    case "auth/email-already-in-use":
    case "auth/credential-already-in-use":
      return isEs
        ? "Ese correo ya está registrado. Intenta iniciar sesión."
        : "That email is already registered. Try signing in instead.";
    case "auth/weak-password":
      return isEs
        ? "La contraseña debe tener al menos 6 caracteres."
        : "Password must be at least 6 characters long.";
    case "auth/invalid-email":
      return isEs
        ? "Por favor ingresa un correo electrónico válido."
        : "Please enter a valid email address.";
    case "auth/popup-closed-by-user":
      return isEs
        ? "Se cerró la ventana antes de completar la verificación."
        : "The sign-in window was closed before finishing.";
    case "auth/popup-blocked":
      return isEs
        ? "Tu navegador bloqueó la ventana emergente. Permite ventanas emergentes e intenta de nuevo."
        : "Your browser blocked the pop-up. Allow pop-ups and try again.";
    case "auth/network-request-failed":
      return isEs
        ? "Error de conexión. Revisa tu internet e intenta de nuevo."
        : "Network error. Check your internet connection and try again.";
    case "auth/too-many-requests":
      return isEs
        ? "Demasiados intentos. Espera un momento e intenta de nuevo."
        : "Too many attempts. Please wait a moment and try again.";
    case "auth/requires-recent-login":
      return isEs
        ? "Por seguridad, vuelve a verificar tu cuenta antes de continuar."
        : "For your security, please verify your account again before continuing.";
    default:
      return isEs
        ? "No se pudo completar la acción. Intenta de nuevo."
        : "Could not complete this action. Please try again.";
  }
}
