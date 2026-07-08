import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  GoogleAuthProvider,
  signInWithPopup,
  signInAnonymously,
} from "firebase/auth";

import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
} from "firebase/firestore";

const googleProvider = new GoogleAuthProvider();

import { auth, db } from "./client";
import { UserProfile } from "@/types/user";
export async function registerWithEmail(
  email: string,
  password: string,
  displayName: string
) {
  const credential = await createUserWithEmailAndPassword(
    auth,
    email,
    password
  );

  const user = credential.user;

  await setDoc(doc(db, "users", user.uid), {
    id: user.uid,
    email,
    displayName,
    baseCurrency: "HNL",
    financialGoals: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return user;
}

export async function loginWithEmail(
  email: string,
  password: string
) {
  const credential = await signInWithEmailAndPassword(
    auth,
    email,
    password
  );

  return credential.user;
}

export async function resetPassword(email: string) {
  return sendPasswordResetEmail(auth, email);
}

export async function logout() {
  return signOut(auth);
}


export async function getUserProfile(
  uid: string
): Promise<UserProfile | null> {
  const snapshot = await getDoc(
    doc(db, "users", uid)
  );

  if (!snapshot.exists()) {
    return null;
  }

  return snapshot.data() as UserProfile;
}

export async function loginWithGoogle() {
  const credential =
    await signInWithPopup(
      auth,
      googleProvider
    );

  const user = credential.user;

  const userRef = doc(
    db,
    "users",
    user.uid
  );

  const snapshot =
    await getDoc(userRef);

  if (!snapshot.exists()) {
    await setDoc(userRef, {
      id: user.uid,
      email: user.email,
      displayName:
        user.displayName ?? "",
      baseCurrency: "HNL",
      financialGoals: [],
      createdAt:
        serverTimestamp(),
      updatedAt:
        serverTimestamp(),
    });
  }

  return user;
}

export async function loginAsGuest() {
  const credential =
    await signInAnonymously(auth);

  const user = credential.user;

  const userRef = doc(
    db,
    "users",
    user.uid
  );

  const snapshot =
    await getDoc(userRef);

  if (!snapshot.exists()) {
    await setDoc(userRef, {
      id: user.uid,
      email: "",
      displayName: "Guest User",

      baseCurrency: "HNL",

      isGuest: true,
      authProvider: "guest",

      financialGoals: [],

      createdAt:
        serverTimestamp(),

      updatedAt:
        serverTimestamp(),
    });
  }

  return user;
}

export async function updateUserProfile(
  uid: string,
  data: {
    displayName?: string;
    baseCurrency?: "HNL" | "USD";
    timezone?: string;
    financialGoals?: string[];
  }
) {
  const userRef = doc(db, "users", uid);

  await updateDoc(userRef, {
    ...data,
    updatedAt: serverTimestamp(),
  });
}