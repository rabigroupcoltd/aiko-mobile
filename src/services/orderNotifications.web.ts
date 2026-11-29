// Web build: order offers are a rider feature; riders use the native app.
import type { PushData } from '@/modules/notifications/notificationsTypes';

export async function displayOrderOffer(_data: PushData): Promise<void> {}

export async function clearOrderNotification(_orderId?: string): Promise<void> {}
