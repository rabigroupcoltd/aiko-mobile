// Web build: native FCM is not available in the browser. Web push for the
// customer PWA comes in a later step (service worker + firebase/messaging);
// until then these are safe no-ops so shared code can call them.
import type { PushData } from '@/modules/notifications/notificationsTypes';

export interface RemoteMessage {
  data?: Record<string, string | object>;
}

export function readPushData(message: RemoteMessage | null | undefined): PushData {
  return (message?.data ?? {}) as PushData;
}

export async function requestPushPermission(): Promise<boolean> {
  return false;
}

export async function registerPushToken(): Promise<string | null> {
  return null;
}

export async function unregisterPushToken(): Promise<void> {}

export function onPushTokenRefresh(_handler: (token: string) => void): () => void {
  return () => undefined;
}

export function onPushOpened(_handler: (message: RemoteMessage) => void): () => void {
  return () => undefined;
}

export async function getInitialPushNotification(): Promise<RemoteMessage | null> {
  return null;
}
