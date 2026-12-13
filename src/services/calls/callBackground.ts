import notifee, { EventType } from '@notifee/react-native';

import * as callsApi from '@/modules/calls/callsApi';
import type { PushData } from '@/modules/notifications/notificationsTypes';
import { createLogger } from '@/utils/logger';
import { hangUp, setPendingAnswer } from './callController';
import {
  CALL_ACTIONS,
  clearIncomingCall,
  registerCallForegroundService,
  showIncomingCall,
  showMissedCall,
} from './callNotifications';

const log = createLogger('call:bg');

/** CALL_INCOMING / CALL_ENDED pushes that arrive while the app is in the background or closed. */
export async function handleCallPush(data: PushData): Promise<boolean> {
  if (data.type === 'CALL_INCOMING' && data.callId) {
    await showIncomingCall({
      callId: data.callId,
      orderId: data.orderId,
      orderCode: data.orderCode,
      callerName: data.callerName,
      callerRole: data.callerRole,
      createdAt: data.createdAt,
      ringSeconds: data.ringSeconds ? Number(data.ringSeconds) : undefined,
    });
    return true;
  }

  if (data.type === 'CALL_ENDED' && data.callId) {
    await clearIncomingCall(data.callId);
    if (data.missed === 'true') await showMissedCall(data.callerName, data.orderId);
    return true;
  }

  return false;
}

/**
 * Start-up registration (index.ts): the call's foreground service, and the
 * Decline / Hang up buttons pressed while the app is not on screen. Answer
 * opens the app, which picks it up in useCallEvents.
 */
export function registerCallBackgroundHandlers(): void {
  registerCallForegroundService();

  notifee.onBackgroundEvent(async ({ type, detail }) => {
    if (type !== EventType.ACTION_PRESS) return;

    const callId = detail.notification?.data?.callId as string | undefined;

    try {
      switch (detail.pressAction?.id) {
        case CALL_ACTIONS.DECLINE:
          if (!callId) return;
          await clearIncomingCall(callId);
          await callsApi.declineCall(callId);
          return;

        case CALL_ACTIONS.ACCEPT:
          // Opens the app (launchActivity); useCallEvents answers once it is on screen.
          if (callId) setPendingAnswer(callId);
          return;

        case CALL_ACTIONS.HANG_UP:
          await hangUp();
          return;

        default:
          return;
      }
    } catch (error) {
      log.warn('Call notification action failed', error);
    }
  });
}
