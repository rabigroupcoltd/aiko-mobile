// Web build: no background JS or notification buttons; the open page hears
// calls over the socket (useCallEvents).
import type { PushData } from '@/modules/notifications/notificationsTypes';

export async function handleCallPush(_data: PushData): Promise<boolean> {
  return false;
}

export function registerCallBackgroundHandlers(): void {}
