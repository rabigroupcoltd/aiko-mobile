import notifee, {
  AndroidCategory,
  AndroidForegroundServiceType,
  AndroidImportance,
  AndroidVisibility,
} from '@notifee/react-native';
import { Platform } from 'react-native';

import { createLogger } from '@/utils/logger';

const log = createLogger('call:notify');

export const CALL_RING_CHANNEL_ID = 'aiko-calls';
const CALL_ONGOING_CHANNEL_ID = 'aiko-call-ongoing';
const MISSED_CHANNEL_ID = 'aiko-orders';

const ONGOING_NOTIFICATION_ID = 'call:ongoing';

export const CALL_ACTIONS = {
  ACCEPT: 'call-accept',
  DECLINE: 'call-decline',
  HANG_UP: 'call-hangup',
} as const;

export const ringingNotificationId = (callId: string) => `call:${callId}`;
export const isRingingNotificationId = (id?: string) =>
  Boolean(id?.startsWith('call:') && id !== ONGOING_NOTIFICATION_ID);

export interface IncomingCallDisplay {
  callId: string;
  orderId?: string;
  orderCode?: string | null;
  callerName?: string | null;
  callerRole?: string | null;
  createdAt?: string;
  ringSeconds?: number;
}

let foregroundServiceRegistered = false;

/**
 * Notifee runs a foreground service while its task promise is pending. The
 * call keeps it alive (stopCallService resolves nothing, it stops the service).
 * Must be registered at start-up, before any call notification is shown.
 */
export function registerCallForegroundService(): void {
  if (Platform.OS !== 'android' || foregroundServiceRegistered) return;
  foregroundServiceRegistered = true;
  notifee.registerForegroundService(() => new Promise<void>(() => {}));
}

async function ensureCallChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;

  await notifee.createChannel({
    id: CALL_RING_CHANNEL_ID,
    name: 'Incoming calls',
    description: 'Rings when your rider or customer calls you in the app.',
    importance: AndroidImportance.HIGH,
    visibility: AndroidVisibility.PUBLIC,
    sound: 'default',
    vibration: true,
    vibrationPattern: [300, 700, 300, 700],
    bypassDnd: false,
  });

  await notifee.createChannel({
    id: CALL_ONGOING_CHANNEL_ID,
    name: 'Ongoing call',
    description: 'Shown while you are on an in-app call.',
    importance: AndroidImportance.LOW,
    visibility: AndroidVisibility.PUBLIC,
    vibration: false,
  });
}

const roleLabel = (role?: string | null) =>
  role === 'RIDER' ? 'Your rider' : role === 'CUSTOMER' ? 'Your customer' : 'Aiko call';

/** Rings: a full-screen incoming call on a locked phone, a heads-up banner otherwise. */
export async function showIncomingCall(call: IncomingCallDisplay): Promise<void> {
  if (Platform.OS !== 'android') return;

  try {
    await ensureCallChannels();

    // Stop ringing at the same moment the server gives up on the call.
    const ringMs = (call.ringSeconds ?? 35) * 1000;
    const elapsed = call.createdAt ? Date.now() - Date.parse(call.createdAt) : 0;
    const remaining = Math.max(ringMs - (Number.isFinite(elapsed) ? elapsed : 0), 1000);

    const name = call.callerName || 'Someone';
    const order = call.orderCode ? ` · order ${call.orderCode}` : '';

    await notifee.displayNotification({
      id: ringingNotificationId(call.callId),
      title: `${name} is calling`,
      body: `${roleLabel(call.callerRole)} · Aiko call${order}`,
      data: {
        kind: 'call',
        callId: call.callId,
        ...(call.orderId ? { orderId: call.orderId } : {}),
      },
      android: {
        channelId: CALL_RING_CHANNEL_ID,
        category: AndroidCategory.CALL,
        importance: AndroidImportance.HIGH,
        visibility: AndroidVisibility.PUBLIC,
        ongoing: true,
        autoCancel: false,
        loopSound: true,
        lightUpScreen: true,
        timeoutAfter: remaining,
        pressAction: { id: 'default', launchActivity: 'default' },
        fullScreenAction: { id: 'default', launchActivity: 'default' },
        actions: [
          { title: 'Decline', pressAction: { id: CALL_ACTIONS.DECLINE } },
          { title: 'Answer', pressAction: { id: CALL_ACTIONS.ACCEPT, launchActivity: 'default' } },
        ],
      },
    });
  } catch (error) {
    log.warn('Could not show the incoming call', error);
  }
}

export async function clearIncomingCall(callId?: string): Promise<void> {
  if (!callId) return;
  try {
    await notifee.cancelNotification(ringingNotificationId(callId));
  } catch (error) {
    log.warn('Could not clear the incoming call', error);
  }
}

/** Calls still ringing on this phone (the notification is the record of it). */
export async function ringingCallIds(): Promise<string[]> {
  if (Platform.OS !== 'android') return [];
  try {
    const shown = await notifee.getDisplayedNotifications();
    return shown
      .filter((entry) => isRingingNotificationId(entry.id ?? entry.notification?.id))
      .map((entry) => String(entry.notification?.data?.callId ?? ''))
      .filter(Boolean);
  } catch {
    return [];
  }
}

export async function showMissedCall(callerName: string | null | undefined, orderId?: string): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await notifee.displayNotification({
      title: 'Missed call',
      body: `${callerName || 'Someone'} called you on Aiko`,
      data: { kind: 'missed-call', ...(orderId ? { orderId } : {}) },
      android: {
        channelId: MISSED_CHANNEL_ID,
        importance: AndroidImportance.DEFAULT,
        pressAction: { id: 'default', launchActivity: 'default' },
        autoCancel: true,
      },
    });
  } catch (error) {
    log.warn('Could not show the missed call', error);
  }
}

/** Keeps the microphone and the call alive while the app is in the background. */
export async function startCallService(peerName: string | null | undefined): Promise<void> {
  if (Platform.OS !== 'android') return;

  try {
    await ensureCallChannels();
    await notifee.displayNotification({
      id: ONGOING_NOTIFICATION_ID,
      title: 'Aiko call',
      body: `On a call with ${peerName || 'your contact'}`,
      android: {
        channelId: CALL_ONGOING_CHANNEL_ID,
        category: AndroidCategory.CALL,
        asForegroundService: true,
        foregroundServiceTypes: [
          AndroidForegroundServiceType.FOREGROUND_SERVICE_TYPE_MICROPHONE,
        ],
        ongoing: true,
        autoCancel: false,
        colorized: true,
        color: '#0E8F4E',
        pressAction: { id: 'default', launchActivity: 'default' },
        actions: [{ title: 'Hang up', pressAction: { id: CALL_ACTIONS.HANG_UP } }],
      },
    });
  } catch (error) {
    log.warn('Could not start the call service', error);
  }
}

export async function stopCallService(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await notifee.stopForegroundService();
    await notifee.cancelNotification(ONGOING_NOTIFICATION_ID);
  } catch (error) {
    log.warn('Could not stop the call service', error);
  }
}
