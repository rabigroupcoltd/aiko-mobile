// Web build: no native push yet. Live order updates still arrive over the
// socket while the app is open; web push is added in a later step.
import type { PushData } from '@/modules/notifications/notificationsTypes';

export interface UsePushNotificationsOptions {
  onOpen?: (data: PushData) => void;
}

export function usePushNotifications(_options: UsePushNotificationsOptions = {}) {}
