// Web build: web push through the service worker (see services/pushNotifications.web.ts).
// The worker shows notifications while the app is closed or in the background;
// with the app on screen the socket already updates it, so there is nothing to
// show here — only registration and opening the right screen on a tap.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { ORDERS_QUERY_KEY } from '@/modules/orders/ordersController';
import type { PushData } from '@/modules/notifications/notificationsTypes';
import {
  getInitialPushNotification,
  onPushOpened,
  readPushData,
  registerPushToken,
  type RemoteMessage,
} from '@/services/pushNotifications';
import { useAuthStore } from '@/store/authStore';

export interface UsePushNotificationsOptions {
  onOpen?: (data: PushData, message: RemoteMessage) => void;
}

export function usePushNotifications({ onOpen }: UsePushNotificationsOptions = {}) {
  const accessToken = useAuthStore((state) => state.accessToken);
  const queryClient = useQueryClient();

  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;

  const handledLaunch = useRef(false);

  // Permission given earlier: refresh this browser's registration quietly.
  useEffect(() => {
    if (!accessToken) return;
    void registerPushToken();
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken) return;

    const handle = (message: RemoteMessage) => {
      const data = readPushData(message);
      void queryClient.invalidateQueries({ queryKey: [ORDERS_QUERY_KEY] });
      onOpenRef.current?.(data, message);
    };

    if (!handledLaunch.current) {
      handledLaunch.current = true;
      void getInitialPushNotification().then((message) => {
        if (message) handle(message);
      });
    }

    return onPushOpened(handle);
  }, [accessToken, queryClient]);
}
