import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';

import type { GoogleAccount } from '@/types/models';
import { createLogger } from '@/utils/logger';
import { getAuthInstance } from './firebaseAuth';

const log = createLogger('googleAuth:web');

/** On web the Google popup is run by Firebase, so only the Firebase config is needed. */
export const isGoogleSignInConfigured = true;

export type GoogleSignInResult =
  | { ok: true; account: GoogleAccount; idToken: string | null }
  | {
      ok: false;
      reason: 'cancelled' | 'in-progress' | 'no-play-services' | 'not-configured' | 'developer-error' | 'error';
      message?: string;
    };

/**
 * Opens Google's account chooser in a popup and returns the Google ID token,
 * the same shape the native SDK returns, so the Welcome screen is unchanged.
 * Must be called straight from a tap: browsers (iPhone Safari especially)
 * block popups opened after an await.
 */
export async function signInWithGoogle(): Promise<GoogleSignInResult> {
  const provider = new GoogleAuthProvider();
  provider.addScope('profile');
  provider.addScope('email');
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const result = await signInWithPopup(getAuthInstance(), provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const profile = result.user.providerData.find((p) => p.providerId === 'google.com') ?? result.user;
    const [givenName, ...rest] = (result.user.displayName ?? '').split(' ');

    return {
      ok: true,
      idToken: credential?.idToken ?? null,
      account: {
        id: profile.uid,
        email: result.user.email ?? '',
        givenName: givenName || null,
        familyName: rest.join(' ') || null,
        photoUrl: result.user.photoURL ?? null,
      },
    };
  } catch (error: any) {
    switch (error?.code) {
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
      case 'auth/user-cancelled':
        return { ok: false, reason: 'cancelled' };
      case 'auth/popup-blocked':
        return { ok: false, reason: 'error', message: 'Your browser blocked the Google window. Allow pop-ups and try again.' };
      case 'auth/unauthorized-domain':
      case 'auth/invalid-api-key':
      case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
        log.error('Firebase web auth is not configured for this domain/key', error);
        return { ok: false, reason: 'not-configured' };
      default:
        log.error('web sign-in failed', error);
        return { ok: false, reason: 'error', message: error?.message };
    }
  }
}

export async function signOutOfGoogle(): Promise<void> {
  await signOut(getAuthInstance()).catch(() => undefined);
}

export function describeFailure(reason: Exclude<GoogleSignInResult, { ok: true }>['reason'], message?: string): string {
  switch (reason) {
    case 'cancelled':
      return 'Sign-in was cancelled.';
    case 'not-configured':
      return 'Google sign-in is not set up for this website yet.';
    default:
      return message || "Couldn't sign in with Google. Please try again.";
  }
}
