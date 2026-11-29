import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  browserPopupRedirectResolver,
  inMemoryPersistence,
  initializeAuth,
  signInWithCredential,
  signOut,
  type Auth,
} from 'firebase/auth';

import { FIREBASE_CONFIG } from '@/config/firebase';
import { createLogger } from '@/utils/logger';

const log = createLogger('firebaseAuth:web');

let auth: Auth | null = null;

/**
 * Same as native, plus the popup resolver the browser's Google popup needs.
 * In-memory persistence on purpose: the app keeps its own API session, the
 * Firebase user is only used once to mint the token the backend verifies.
 */
export function getAuthInstance(): Auth {
  if (auth) return auth;
  const app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
  auth = initializeAuth(app, {
    persistence: inMemoryPersistence,
    popupRedirectResolver: browserPopupRedirectResolver,
  });
  return auth;
}

export type FirebaseTokenResult = { ok: true; idToken: string } | { ok: false; message: string };

export async function exchangeGoogleToken(googleIdToken: string): Promise<FirebaseTokenResult> {
  try {
    const result = await signInWithCredential(getAuthInstance(), GoogleAuthProvider.credential(googleIdToken));
    return { ok: true, idToken: await result.user.getIdToken() };
  } catch (error: any) {
    log.error('Google credential exchange failed', error);
    return { ok: false, message: describeFirebaseError(error) };
  }
}

export async function getCurrentIdToken(forceRefresh = false): Promise<string | null> {
  const user = getAuthInstance().currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken(forceRefresh);
  } catch (error) {
    log.warn('Could not refresh the Firebase token', error);
    return null;
  }
}

export async function signOutOfFirebase(): Promise<void> {
  try {
    await signOut(getAuthInstance());
  } catch (error) {
    log.warn('Firebase sign-out failed', error);
  }
}

function describeFirebaseError(error: { code?: string }): string {
  switch (error?.code) {
    case 'auth/invalid-credential':
      return 'That sign-in could not be verified. Please try again.';
    case 'auth/account-exists-with-different-credential':
      return 'This email is already registered with a different sign-in method.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/network-request-failed':
      return 'Your network is slow or off. Check your data and try again.';
    case 'auth/operation-not-allowed':
      return 'Google sign-in is not enabled for this project.';
    default:
      return 'Could not complete sign-in. Please try again.';
  }
}
