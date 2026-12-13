import type { ExpoConfig } from 'expo/config';

const notifeeMavenRepo = require
  .resolve('@notifee/react-native/package.json')
  .replace(/[\\/]package\.json$/, '/android/libs')
  .replace(/\\/g, '/');

// Google Maps SDK keys for the "Choose on map" satellite view. Restrict each
// one in Google Cloud to its app (Android package + SHA-1s / iOS bundle ID).
// Builds without a key fall back to the free street map.
const GOOGLE_MAPS_ANDROID_API_KEY = process.env.GOOGLE_MAPS_ANDROID_API_KEY || undefined;
const GOOGLE_MAPS_IOS_API_KEY = process.env.GOOGLE_MAPS_IOS_API_KEY || undefined;

const config: ExpoConfig = {
  name: 'Aiko',
  slug: 'Aiko',
  scheme: 'aiko',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',

  ios: {
    supportsTablet: false,
    bundleIdentifier: 'com.nuriq.aiko',
    googleServicesFile: './GoogleService-Info.plist',
    config: { usesNonExemptEncryption: false },
    entitlements: { 'aps-environment': 'development' },
    infoPlist: {
      NSCameraUsageDescription:
        'Aiko uses the camera to take your profile photo, verify that you are a real person, and capture your documents.',
      NSLocationWhenInUseUsageDescription:
        'Aiko uses your location to set your pickup point and, for riders, to send you orders nearby.',
      NSMicrophoneUsageDescription:
        'Aiko uses the microphone for in-app calls between you and your rider or customer.',
      // audio: an in-app call keeps going with the app minimised or the screen locked.
      UIBackgroundModes: ['remote-notification', 'audio'],
    },
  },

  android: {
    package: 'com.nuriq.aiko',
    googleServicesFile: './google-services.json',
    predictiveBackGestureEnabled: false,
    adaptiveIcon: {
      backgroundColor: '#0D8A41',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    permissions: [
      'android.permission.CAMERA',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_COARSE_LOCATION',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_LOCATION',
      // In-app calls (LiveKit) — see plugins/withCallService.js.
      'android.permission.RECORD_AUDIO',
      'android.permission.MODIFY_AUDIO_SETTINGS',
      'android.permission.FOREGROUND_SERVICE_MICROPHONE',
      'android.permission.USE_FULL_SCREEN_INTENT',
    ],
    blockedPermissions: [
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_EXTERNAL_STORAGE',
      'com.google.android.gms.permission.AD_ID',
    ],
  },

  web: {
    favicon: './assets/favicon.png',
  },

  extra: {
    eas: {
      projectId: '4c6c28f1-6fbc-4f6c-a719-d26d5b627cfa',
    },
    // Which builds may use Google maps (read by src/components/booking/pickerMap).
    googleMaps: {
      android: Boolean(GOOGLE_MAPS_ANDROID_API_KEY),
      ios: Boolean(GOOGLE_MAPS_IOS_API_KEY),
    },
  },

  experiments: {
    tsconfigPaths: true,
  },

  plugins: [
    [
      'expo-build-properties',
      {
        android: {
          minSdkVersion: 26,
          compileSdkVersion: 36,
          targetSdkVersion: 36,
          kotlinVersion: '2.2.21',
          extraMavenRepos: [notifeeMavenRepo],
        },
        ios: {
          deploymentTarget: '16.4',
          useFrameworks: 'static',
          forceStaticLinking: ['RNFBApp', 'RNFBMessaging'],
        },
      },
    ],
    [
      'expo-camera',
      {
        cameraPermission:
          'Aiko needs your camera to capture your photo and documents.',
        recordAudioAndroid: false,
      },
    ],
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        backgroundColor: '#0D8A41',
        imageWidth: 180,
      },
    ],
    [
      'react-native-document-scanner-plugin',
      {
        cameraPermission:
          'Aiko uses the camera to scan your driver’s licence and ID.',
      },
    ],
    '@react-native-google-signin/google-signin',
    '@react-native-firebase/app',
    '@react-native-firebase/messaging',
    [
      'expo-location',
      {
        locationAlwaysAndWhenInUsePermission:
          'Aiko sends your location to the dispatcher while you are online so orders near you can reach you, even when the app is in the background.',
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
        isIosBackgroundLocationEnabled: true,
      },
    ],
    '@maplibre/maplibre-react-native',
    [
      'react-native-maps',
      {
        androidGoogleMapsApiKey: GOOGLE_MAPS_ANDROID_API_KEY,
        iosGoogleMapsApiKey: GOOGLE_MAPS_IOS_API_KEY,
      },
    ],
    '@react-native-community/datetimepicker',
    // "by NurIQ Solutions" at the bottom of the Android 12+ launch screen.
    './plugins/withSplashBranding',
    // In-app voice calls between customers and riders.
    ['@livekit/react-native-expo-plugin', { android: { audioType: 'communication' } }],
    '@config-plugins/react-native-webrtc',
    './plugins/withCallService',
  ],
};

export default config;
