import notifee, { EventType, type Event } from '@notifee/react-native';
import { getApp } from '@react-native-firebase/app';
import { getMessaging, onMessage } from '@react-native-firebase/messaging';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import type { PushData } from '@/modules/notifications/notificationsTypes';
import { openCallScreen } from '@/navigation/navigationRef';
import {
  answer,
  answerPending,
  decline,
  hangUp,
  receiveAccepted,
  receiveEnded,
  receiveIncoming,
  resumeRingingCall,
} from '@/services/calls/callController';
import {
  CALL_ACTIONS,
  clearIncomingCall,
  isRingingNotificationId,
  ringingCallIds,
} from '@/services/calls/callNotifications';
import { useAuthStore } from '@/store/authStore';
import { isCallLive, useCallStore } from '@/store/callStore';
import { createLogger } from '@/utils/logger';
import { useRideEvents } from './useRideSocket';

const log = createLogger('call:events');

const CALL_CODES = ['CALL_INCOMING', 'CALL_ACCEPTED', 'CALL_ENDED'] as const;

/** A press on one of our call notifications, wherever the app was. */
function handleNotificationPress(event: Event): void {
  const { type, detail } = event;
  const notification = detail.notification;
  const callId = notification?.data?.callId as string | undefined;

  if (type === EventType.ACTION_PRESS) {
    switch (detail.pressAction?.id) {
      case CALL_ACTIONS.ACCEPT:
        if (callId) void answer(callId);
        return;
      case CALL_ACTIONS.DECLINE:
        if (callId) void decline(callId);
        return;
      case CALL_ACTIONS.HANG_UP:
        void hangUp();
        return;
      default:
        return;
    }
  }

  if (type !== EventType.PRESS) return;

  if (isRingingNotificationId(notification?.id) && callId) {
    void resumeRingingCall(callId);
    return;
  }

  // The ongoing-call notification.
  if (notification?.id === 'call:ongoing' && isCallLive(useCallStore.getState().phase)) {
    openCallScreen();
  }
}

/** Looks for a call ringing on this phone — e.g. the app was opened by the full-screen ring. */
async function pickUpRingingCall(): Promise<void> {
  if (await answerPending()) return;
  if (isCallLive(useCallStore.getState().phase)) return;

  const [callId] = await ringingCallIds();
  if (callId) await resumeRingingCall(callId);
}

/**
 * In-app calls: rings for CALL_INCOMING, follows the other side's answer or
 * hang-up, and handles the Answer/Decline/Hang up buttons on notifications.
 * Mounted once, in App.
 */
export function useCallEvents(): void {
  const accessToken = useAuthStore((s) => s.accessToken);
  const userId = useAuthStore((s) => s.user?.id);
  const ready = Boolean(accessToken && userId);

  const handledLaunch = useRef(false);

  useRideEvents(
    CALL_CODES,
    (data, code) => {
      const call = data.call;
      if (!call) return;
      if (code === 'CALL_INCOMING') void receiveIncoming(call);
      else if (code === 'CALL_ACCEPTED') receiveAccepted(call);
      else receiveEnded(call);
    },
    ready,
  );

  // The socket can be down (bad network) while FCM still gets through.
  useEffect(() => {
    if (!ready) return;

    return onMessage(getMessaging(getApp()), (message) => {
      const data = (message.data ?? {}) as PushData;
      if (data.type === 'CALL_INCOMING' && data.callId) {
        void resumeRingingCall(data.callId);
      } else if (data.type === 'CALL_ENDED' && data.callId) {
        const { call } = useCallStore.getState();
        if (call?.id !== data.callId) void clearIncomingCall(data.callId);
      }
    });
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    return notifee.onForegroundEvent(handleNotificationPress);
  }, [ready]);

  // Opened from a call notification while the app was closed.
  useEffect(() => {
    if (!ready || handledLaunch.current) return;
    handledLaunch.current = true;

    void (async () => {
      try {
        const initial = await notifee.getInitialNotification();
        const callId = initial?.notification?.data?.callId as string | undefined;

        if (initial && callId && initial.pressAction?.id === CALL_ACTIONS.ACCEPT) {
          await answer(callId);
          return;
        }
        if (initial && callId) {
          await resumeRingingCall(callId);
          return;
        }
        await pickUpRingingCall();
      } catch (error) {
        log.warn('Could not check the launch notification', error);
      }
    })();
  }, [ready]);

  // Back in the app while a call rings in the notification shade.
  useEffect(() => {
    if (!ready) return;

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void pickUpRingingCall();
    });
    return () => sub.remove();
  }, [ready]);
}
