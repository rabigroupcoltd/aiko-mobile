/**
 * Web push for the customer web app (PWA), through Firebase Cloud Messaging.
 *
 * The browser's FCM token is registered with the API as platform PWA, and the
 * backend sends the same pushes it sends the phone app (order updates, chat,
 * calls). public/sw.js shows them while the app is closed or in the
 * background; with the app on screen the socket already updated it.
 *
 * iPhone: web push only works once Aiko is added to the Home Screen and opened
 * from there (iOS 16.4+). Permission must be asked from a tap.
 */
import { getApp, getApps, initializeApp } from 'firebase/app';
import { deleteToken, getMessaging, getToken, isSupported } from 'firebase/messaging';
import { useSyncExternalStore } from 'react';

import { FIREBASE_CONFIG } from '@/config/firebase';
import { registerDevice, unregisterDevice } from '@/modules/notifications/notificationsController';
import type { PushData } from '@/modules/notifications/notificationsTypes';
import { createLogger } from '@/utils/logger';

const log = createLogger('push:web');

const VAPID_KEY = process.env.EXPO_PUBLIC_FIREBASE_VAPID_KEY;
const SW_URL = '/sw.js';
const TOKEN_KEY = 'aiko-web-push-token';
const DEVICE_KEY = 'aiko-web-device-id';
/** The service worker opens a fresh window at /?push=<json> when no tab is open. */
const LAUNCH_PARAM = 'push';
const OPEN_MESSAGE = 'aiko:push-open';

export interface RemoteMessage {
  data?: Record<string, string | object>;
}

/**
 * - unsupported: this browser cannot do web push (or it is not configured).
 * - needs-install: iPhone/iPad in Safari — add to Home Screen first.
 * - off: not asked yet. blocked: denied in site settings. on: registered.
 */
export type WebPushState = 'unsupported' | 'needs-install' | 'off' | 'working' | 'blocked' | 'on';

// ─── Environment ──────────────────────────────────────────────────────────────

const isBrowser = typeof window !== 'undefined';

function isIos(): boolean {
  if (!isBrowser) return false;
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function isStandalone(): boolean {
  if (!isBrowser) return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

// FCM in a browser needs a Firebase *Web* app ("1:…:web:…"); FIREBASE_CONFIG
// falls back to the Android app's id, which cannot get a web push token.
const configured = Boolean(VAPID_KEY && FIREBASE_CONFIG.apiKey && /:web:/.test(FIREBASE_CONFIG.appId));

function initialState(): WebPushState {
  if (!isBrowser || !configured || !('serviceWorker' in navigator)) return 'unsupported';
  if (isIos() && !isStandalone()) return 'needs-install';
  if (!('Notification' in window) || !('PushManager' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission === 'granted') return 'working';
  return 'off';
}

// ─── State for the "turn on notifications" prompt ─────────────────────────────

let state: WebPushState = initialState();
const listeners = new Set<() => void>();

function setState(next: WebPushState) {
  state = next;
  listeners.forEach((listener) => listener());
}

export function useWebPushState(): WebPushState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}

// ─── Storage helpers ──────────────────────────────────────────────────────────

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Private browsing: works for this session only.
  }
}

function deviceId(): string {
  let id = read(DEVICE_KEY);
  if (!id) {
    id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `web-${Date.now()}`;
    write(DEVICE_KEY, id);
  }
  return id;
}

function describeBrowser(): string {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /SamsungBrowser/.test(ua)
      ? 'Samsung Internet'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : 'Browser';
  const os = /Android/.test(ua) ? 'Android' : isIos() ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : '';
  return `Aiko web · ${browser}${os ? ` on ${os}` : ''}`;
}

// ─── Firebase ─────────────────────────────────────────────────────────────────

async function messaging() {
  if (!configured || !(await isSupported().catch(() => false))) return null;
  const app = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
  return getMessaging(app);
}

async function serviceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  // The same worker as the offline app shell (registered in platformSetup.web.ts).
  const registration = await navigator.serviceWorker.register(SW_URL);
  await navigator.serviceWorker.ready;
  return registration;
}

/** Gets this browser's FCM token and hands it to the API. */
async function register(): Promise<string | null> {
  const instance = await messaging();
  const registration = instance ? await serviceWorker() : null;
  if (!instance || !registration) return null;

  const token = await getToken(instance, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration });
  if (!token) return null;

  if (read(TOKEN_KEY) !== token || !read(`${TOKEN_KEY}:sent`)) {
    await registerDevice({
      token,
      platform: 'PWA',
      deviceId: deviceId(),
      deviceName: describeBrowser(),
    });
    write(`${TOKEN_KEY}:sent`, '1');
  }
  write(TOKEN_KEY, token);
  return token;
}

// ─── Same exports as the native pushNotifications.ts ─────────────────────────

export function readPushData(message: RemoteMessage | null | undefined): PushData {
  return (message?.data ?? {}) as PushData;
}

/** Asks for permission — must run from a tap. */
export async function requestPushPermission(): Promise<boolean> {
  if (state === 'unsupported' || state === 'needs-install') return false;
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    setState(permission === 'denied' ? 'blocked' : 'off');
    return false;
  }
  return true;
}

/**
 * Signed in: refreshes the registration when permission was already given.
 * Never prompts — use enableWebPush() from a button for that.
 */
export async function registerPushToken(): Promise<string | null> {
  if (state === 'unsupported' || state === 'needs-install') return null;
  if (!('Notification' in window) || Notification.permission !== 'granted') return null;

  try {
    const token = await register();
    setState(token ? 'on' : 'unsupported');
    return token;
  } catch (error) {
    log.warn('Web push registration failed', error);
    setState('off');
    return null;
  }
}

/** The "Turn on notifications" button. */
export async function enableWebPush(): Promise<boolean> {
  setState('working');
  if (!(await requestPushPermission())) return false;
  return Boolean(await registerPushToken());
}

/** On sign-out, before the session is cleared. */
export async function unregisterPushToken(): Promise<void> {
  const token = read(TOKEN_KEY);
  write(TOKEN_KEY, null);
  write(`${TOKEN_KEY}:sent`, null);
  if (!token) return;

  await Promise.allSettled([
    unregisterDevice({ token }),
    messaging().then((instance) => (instance ? deleteToken(instance) : false)),
  ]);
  if (state === 'on') setState('working');
}

/** FCM rotates web tokens rarely; registerPushToken on each launch covers it. */
export function onPushTokenRefresh(_handler: (token: string) => void): () => void {
  return () => undefined;
}

/** A notification tapped while an app tab was open: the service worker tells the page. */
export function onPushOpened(handler: (message: RemoteMessage) => void): () => void {
  if (!isBrowser || !('serviceWorker' in navigator)) return () => undefined;

  const listener = (event: MessageEvent) => {
    if (event.data?.type !== OPEN_MESSAGE) return;
    handler({ data: event.data.data ?? {} });
  };
  navigator.serviceWorker.addEventListener('message', listener);
  return () => navigator.serviceWorker.removeEventListener('message', listener);
}

/** A notification that opened a new window: the service worker put its data in the URL. */
export async function getInitialPushNotification(): Promise<RemoteMessage | null> {
  if (!isBrowser) return null;

  try {
    const url = new URL(window.location.href);
    const raw = url.searchParams.get(LAUNCH_PARAM);
    if (!raw) return null;

    url.searchParams.delete(LAUNCH_PARAM);
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    return { data: JSON.parse(raw) };
  } catch {
    return null;
  }
}
