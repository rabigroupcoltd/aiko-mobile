/**
 * Android setup for in-app voice calls (LiveKit).
 *
 * - Notifee's ForegroundService ships as a `shortService`, which Android 14
 *   stops after ~3 minutes and which may not use the microphone. A call runs
 *   it as a `microphone` service instead, so the other person can still be
 *   heard and hear you while the app is minimised or the screen is off.
 * - USE_FULL_SCREEN_INTENT lets an incoming call take over the screen, like
 *   a phone call, even when the phone is locked.
 * - MainActivity may show over the lock screen and wake it, so the
 *   full-screen incoming call (and the call itself) is visible straight away.
 */
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const NOTIFEE_SERVICE = 'app.notifee.core.ForegroundService';

const PERMISSIONS = [
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_MICROPHONE',
  'android.permission.USE_FULL_SCREEN_INTENT',
];

module.exports = function withCallService(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults;

    manifest.manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';

    for (const permission of PERMISSIONS) {
      AndroidConfig.Permissions.ensurePermission(manifest, permission);
    }

    // A manifest from an older build may still block the mic (tools:node="remove").
    for (const entry of manifest.manifest['uses-permission'] ?? []) {
      if (PERMISSIONS.includes(entry.$['android:name']) && entry.$['tools:node'] === 'remove') {
        delete entry.$['tools:node'];
      }
    }

    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);

    application.service = (application.service ?? []).filter(
      (service) => service.$['android:name'] !== NOTIFEE_SERVICE,
    );
    application.service.push({
      $: {
        'android:name': NOTIFEE_SERVICE,
        'android:exported': 'false',
        'android:foregroundServiceType': 'microphone',
        'tools:replace': 'android:foregroundServiceType',
      },
    });

    const mainActivity = AndroidConfig.Manifest.getMainActivityOrThrow(manifest);
    mainActivity.$['android:showWhenLocked'] = 'true';
    mainActivity.$['android:turnScreenOn'] = 'true';

    return config;
  });
};
