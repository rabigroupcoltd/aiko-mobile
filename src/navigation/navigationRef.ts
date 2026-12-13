import { CommonActions, createNavigationContainerRef } from '@react-navigation/native';

import { createLogger } from '@/utils/logger';
import { ROUTES } from './routes';

const log = createLogger('nav');

export const navigationRef = createNavigationContainerRef();

let pending: (() => void) | null = null;

export function onNavigationReady(): void {
  if (!pending) return;

  const run = pending;
  pending = null;
  run();
}

function whenReady(navigate: () => void): void {
  if (navigationRef.isReady()) {
    navigate();
    return;
  }
  pending = navigate;
}

function dispatch(name: string, params: object | undefined, what: string): void {
  whenReady(() => {
    try {
      navigationRef.dispatch(CommonActions.navigate({ name, params }));
    } catch (error) {
      log.warn(`Could not open ${what} from a notification`, error);
    }
  });
}

/**
 * Opens the selfie check from anywhere. `optional` adds a Skip button — used
 * for a new customer right after onboarding. Goes through the root navigator
 * because the caller's own navigator may just have been replaced.
 */
export function openSelfieCheck({ optional = false }: { optional?: boolean } = {}): void {
  whenReady(() => {
    try {
      navigationRef.dispatch(CommonActions.navigate({ name: ROUTES.PROFILE_PHOTO, params: { optional } }));
    } catch (error) {
      log.warn('Could not open the selfie check', error);
    }
  });
}

export function openOrderTracking(orderId: string): void {
  dispatch(
    ROUTES.HOME_TAB,
    { screen: ROUTES.RIDER_FOUND, params: { orderId } },
    'the order',
  );
}

export function openDriverHome(): void {
  dispatch(ROUTES.HOME_TAB, undefined, 'the dashboard');
}

/** Shows the call screen over whatever is open. */
export function openCallScreen(): void {
  whenReady(() => {
    try {
      const current = navigationRef.getCurrentRoute()?.name;
      if (current === ROUTES.CALL) return;
      navigationRef.dispatch(CommonActions.navigate({ name: ROUTES.CALL }));
    } catch (error) {
      log.warn('Could not open the call screen', error);
    }
  });
}

export function closeCallScreen(): void {
  if (!navigationRef.isReady()) return;
  try {
    if (navigationRef.getCurrentRoute()?.name === ROUTES.CALL && navigationRef.canGoBack()) {
      navigationRef.goBack();
    }
  } catch (error) {
    log.warn('Could not close the call screen', error);
  }
}

export function openOrderChat(orderId: string): void {
  dispatch(ROUTES.HOME_TAB, { screen: ROUTES.ORDER_CHAT, params: { orderId } }, 'the chat');
}
