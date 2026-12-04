import type { GoogleAccount } from '@/types/models';
import { createLogger } from '@/utils/logger';

const log = createLogger('googleAuth:web');

/**
 * Web sign-in uses a plain full-page redirect to Google (OpenID Connect
 * implicit flow, `response_type=id_token`), never a popup:
 *
 *  - An iPhone home-screen app (standalone PWA) cannot run popups: the popup
 *    opens outside the app and never reports back, so the button spun forever.
 *  - Firebase's popup flow relays its result through a hidden iframe on
 *    `<project>.firebaseapp.com`. Safari blocks that third-party iframe's
 *    storage, so sign-in failed with `auth/network-request-failed`.
 *
 * Google sends the user back to this site's own origin with the ID token in
 * the URL fragment. No third-party cookie, iframe or popup is involved, so it
 * works the same in Safari, Chrome, installed PWAs and in-app browsers.
 *
 * Google Cloud console requirement: the OAuth client `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`
 * must list `<site origin>/` (with the trailing slash) under
 * "Authorized redirect URIs", and `<site origin>` under "Authorized JavaScript origins".
 */

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';

export const isGoogleSignInConfigured = WEB_CLIENT_ID.length > 0;

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const PENDING_KEY = 'aiko.googleSignIn.pending';
/** A sign-in started longer ago than this is ignored when Google returns. */
const PENDING_MAX_AGE_MS = 15 * 60 * 1000;

export type GoogleSignInResult =
  | { ok: true; account: GoogleAccount; idToken: string | null; rawNonce?: string }
  | {
      ok: false;
      reason: 'cancelled' | 'in-progress' | 'no-play-services' | 'not-configured' | 'developer-error' | 'error';
      message?: string;
    };

type PendingSignIn = { state: string; rawNonce: string; createdAt: number };

/** The result Google redirected back with, captured at startup. Read once. */
let redirectResult: GoogleSignInResult | null = null;

function redirectUri(): string {
  return `${window.location.origin}/`;
}

function randomString(bytes = 32): string {
  const values = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(values, (v) => v.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, '0')).join('');
}

function readPending(): PendingSignIn | null {
  try {
    const raw = window.localStorage.getItem(PENDING_KEY);
    return raw ? (JSON.parse(raw) as PendingSignIn) : null;
  } catch {
    return null;
  }
}

function clearPending(): void {
  try {
    window.localStorage.removeItem(PENDING_KEY);
  } catch {
    // Storage unavailable: nothing to clear.
  }
}

function decodeJwtPayload(token: string): Record<string, any> | null {
  try {
    const part = token.split('.')[1];
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

/**
 * Sends the browser to Google's account chooser. The page navigates away, so
 * the returned promise only settles if the user comes back without signing in
 * (e.g. the Back button restores this page from the browser's page cache).
 * The sign-in itself completes on the next page load: see
 * `captureGoogleRedirectResult` and `takeGoogleRedirectResult`.
 */
export async function signInWithGoogle(): Promise<GoogleSignInResult> {
  if (!isGoogleSignInConfigured) return { ok: false, reason: 'not-configured' };

  let url: string;
  try {
    const state = randomString(16);
    const rawNonce = randomString(32);
    // Google echoes `nonce` into the ID token. We send its SHA-256 and keep the
    // raw value, which is the form Firebase checks a nonce in.
    const nonce = await sha256Hex(rawNonce);

    window.localStorage.setItem(PENDING_KEY, JSON.stringify({ state, rawNonce, createdAt: Date.now() }));

    const params = new URLSearchParams({
      client_id: WEB_CLIENT_ID,
      redirect_uri: redirectUri(),
      response_type: 'id_token',
      scope: 'openid email profile',
      prompt: 'select_account',
      state,
      nonce,
    });
    url = `${GOOGLE_AUTH_URL}?${params.toString()}`;
  } catch (error: any) {
    log.error('Could not start Google sign-in', error);
    return {
      ok: false,
      reason: 'error',
      message: 'This browser blocked sign-in storage. Turn off private browsing and try again.',
    };
  }

  return new Promise<GoogleSignInResult>((resolve) => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      window.removeEventListener('pageshow', onPageShow);
      resolve({ ok: false, reason: 'cancelled' });
    };
    window.addEventListener('pageshow', onPageShow);
    window.location.assign(url);
  });
}

/**
 * Runs once at startup, before navigation touches the URL: if Google just
 * redirected back here, read its answer from the URL fragment, check it
 * belongs to the sign-in this browser started, and remove it from the URL.
 */
export function captureGoogleRedirectResult(): void {
  if (typeof window === 'undefined') return;

  const hash = window.location.hash.startsWith('#') ? window.location.hash.slice(1) : '';
  if (!hash) return;

  const params = new URLSearchParams(hash);
  const idToken = params.get('id_token');
  const error = params.get('error');
  if (!idToken && !error) return;

  // Strip the token from the address bar and history straight away.
  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);

  const pending = readPending();
  clearPending();

  if (!pending || params.get('state') !== pending.state || Date.now() - pending.createdAt > PENDING_MAX_AGE_MS) {
    log.warn('Ignoring a Google redirect that this browser did not start (or that expired)');
    redirectResult = { ok: false, reason: 'error', message: 'That sign-in expired. Please try again.' };
    return;
  }

  if (error) {
    redirectResult =
      error === 'access_denied'
        ? { ok: false, reason: 'cancelled' }
        : { ok: false, reason: 'error', message: params.get('error_description') || undefined };
    if (error !== 'access_denied') log.error('Google returned an error', error);
    return;
  }

  const claims = decodeJwtPayload(idToken!);
  if (!claims || claims.aud !== WEB_CLIENT_ID || typeof claims.exp !== 'number' || claims.exp * 1000 < Date.now()) {
    log.error('Google returned an unusable ID token');
    redirectResult = { ok: false, reason: 'error', message: 'That sign-in could not be verified. Please try again.' };
    return;
  }

  redirectResult = {
    ok: true,
    idToken,
    rawNonce: pending.rawNonce,
    account: {
      id: String(claims.sub ?? ''),
      email: String(claims.email ?? ''),
      givenName: claims.given_name ?? null,
      familyName: claims.family_name ?? null,
      photoUrl: claims.picture ?? null,
    },
  };
}

/** The result Google redirected back with on this page load, handed out once. */
export function takeGoogleRedirectResult(): GoogleSignInResult | null {
  const result = redirectResult;
  redirectResult = null;
  return result;
}

/** Nothing to do: the web flow keeps no Google session in the app. */
export async function signOutOfGoogle(): Promise<void> {}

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
