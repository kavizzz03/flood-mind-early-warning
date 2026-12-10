'use client';

import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithEmailAndPassword, signInWithPopup } from 'firebase/auth';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? '',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? '',
};

export function isFirebaseAuthConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId);
}

function getFirebaseApp(): FirebaseApp {
  if (getApps().length > 0) return getApps()[0];
  return initializeApp(firebaseConfig);
}

/** Open Google Sign-In popup via Firebase Auth and return the verified Firebase ID token. */
export async function signInWithGoogle(): Promise<string> {
  if (!isFirebaseAuthConfigured()) {
    throw new Error(
      'Firebase Web config is missing. Add NEXT_PUBLIC_FIREBASE_* keys to frontend/.env.local and restart the dev server.'
    );
  }
  const app = getFirebaseApp();
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const result = await signInWithPopup(auth, provider);
    return await result.user.getIdToken(true);
  } catch (err: unknown) {
    const code = typeof err === 'object' && err && 'code' in err ? String((err as { code?: unknown }).code) : '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Google sign-in popup was closed before completing authentication.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('Google sign-in popup was blocked by your browser. Please allow popups for this site and try again.');
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error('This domain is not authorized in Firebase Authentication -> Settings -> Authorized domains.');
    }
    if (code === 'auth/network-request-failed') {
      throw new Error('Network error while connecting to Google Authentication. Please check your internet connection.');
    }
    throw err instanceof Error ? err : new Error('Google sign-in failed. Please try again.');
  }
}

/** Sign in with Firebase Auth Email & Password and return a fresh verified Firebase ID token. */
export async function signInWithEmail(email: string, password: string): Promise<string> {
  if (!isFirebaseAuthConfigured()) {
    throw new Error('Firebase Auth is not configured.');
  }
  const app = getFirebaseApp();
  const auth = getAuth(app);
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user.getIdToken(true);
}
