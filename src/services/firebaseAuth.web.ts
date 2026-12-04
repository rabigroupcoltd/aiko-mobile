import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  OAuthProvider,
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
 * Same as native. No popup/redirect resolver on purpose: Google sign-in on web
 * is our own redirect (googleAuth.web.ts), so Firebase never loads its
 * `firebaseapp.com` iframe, which Safari's tracking prevention breaks.
 * In-memory persistence on purpose: the app keeps its own API session, the
 * Firebase user is only used once to mint the token the backend verifies.
 */
export function getAuthInstance(): Auth {
  if (auth) return auth;
  const app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
  auth = initializeAuth(app, { persistence: inMemoryPersistence });
  return auth;
}

export type FirebaseTokenResult = { ok: true; idToken: string } | { ok: false; message: string };

/**
 * The web ID token carries a nonce (SHA-256 of `rawNonce`). Firebase checks a
 * nonce by hashing the raw value it is given, so send that first. If Firebase
 * rejects the nonce form for Google, retry with the plain credential: the same
 * token is still valid, and Google itself already bound it to this sign-in.
 */
export async function exchangeGoogleToken(googleIdToken: string, rawNonce?: string): Promise<FirebaseTokenResult> {
  const auth = getAuthInstance();
  try {
    if (rawNonce) {
      try {
        const withNonce = new OAuthProvider('google.com').credential({ idToken: googleIdToken, rawNonce });
        const result = await signInWithCredential(auth, withNonce);
        return { ok: true, idToken: await result.user.getIdToken() };
      } catch (error: any) {
        if (error?.code !== 'auth/missing-or-invalid-nonce' && error?.code !== 'auth/invalid-credential') throw error;
        log.warn('Nonce credential rejected, retrying without nonce', error?.code);
      }
    }
    const result = await signInWithCredential(auth, GoogleAuthProvider.credential(googleIdToken));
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
    case 'auth/missing-or-invalid-nonce':
      return 'That sign-in could not be verified. Please try again.';
    case 'auth/operation-not-allowed':
      return 'Google sign-in is not enabled for this project.';
    default:
      return 'Could not complete sign-in. Please try again.';
  }
}
