import { Alert, type AlertButton } from 'react-native';

import { captureGoogleRedirectResult } from './googleAuth';

/**
 * Browser-only setup for the customer web app, run once before the app mounts.
 */
export function setupPlatform(): void {
  patchAlert();
  // Before the app mounts: navigation rewrites the URL, which would drop the
  // ID token Google just put in the URL fragment.
  captureGoogleRedirectResult();
  registerServiceWorker();
}

/** Offline app shell (public/sw.js). Production builds only, so dev reloads stay fresh. */
function registerServiceWorker() {
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error) => {
      console.warn('Service worker registration failed', error);
    });
  });
}

/**
 * react-native-web's Alert.alert does nothing, which would make every error
 * dialog in the app silent. Map it onto the browser's own dialogs: one button
 * (or none) → alert(); two or more → confirm(), where OK runs the last
 * non-cancel button and Cancel runs the cancel button.
 */
function patchAlert() {
  Alert.alert = (title: string, message?: string, buttons?: AlertButton[]) => {
    const text = [title, message].filter(Boolean).join('\n\n');

    if (!buttons || buttons.length <= 1) {
      window.alert(text);
      buttons?.[0]?.onPress?.();
      return;
    }

    const cancel = buttons.find((b) => b.style === 'cancel');
    const action = [...buttons].reverse().find((b) => b.style !== 'cancel') ?? buttons[buttons.length - 1];
    if (window.confirm(text)) action.onPress?.();
    else cancel?.onPress?.();
  };
}
