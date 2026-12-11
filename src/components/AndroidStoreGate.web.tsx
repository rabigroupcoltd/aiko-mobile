import { useEffect, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AikoMark } from '@/components/brand/AikoMark';
import { BrandBackdrop } from '@/components/brand/BrandBackdrop';
import { Button } from '@/components/ui';
import { green, spacing } from '@/theme';

const PACKAGE_ID = 'com.nuriq.aiko';
const PLAY_URL = `https://play.google.com/store/apps/details?id=${PACKAGE_ID}`;
/** Opens the Play Store app itself on Android, falling back to the Play website. */
const PLAY_INTENT =
  `intent://details?id=${PACKAGE_ID}#Intent;scheme=market;package=com.android.vending;` +
  `S.browser_fallback_url=${encodeURIComponent(PLAY_URL)};end`;

/** Add ?web=1 to the address to use the web app on Android anyway (staff testing). */
const STAY_PARAM = 'web';
const STAY_KEY = 'aiko.androidWebAllowed';

function isAndroid(): boolean {
  return typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);
}

function allowedToStay(): boolean {
  try {
    if (new URLSearchParams(window.location.search).get(STAY_PARAM) === '1') {
      sessionStorage.setItem(STAY_KEY, '1');
      return true;
    }
    return sessionStorage.getItem(STAY_KEY) === '1';
  } catch {
    return false;
  }
}

// Decided once per page load, before anything renders.
const SEND_TO_PLAY = isAndroid() && !allowedToStay();

/**
 * Web app only: Android phones get the real app from Google Play instead of
 * the PWA. On Android the page goes straight to the Play listing; if the
 * person comes back, they see this page with a button to the Play Store.
 * iPhone and computers carry on to the web app.
 */
export function AndroidStoreGate({ children }: { children: ReactNode }) {
  useEffect(() => {
    // replace(): the web app is not left in history, so Back doesn't bounce here again.
    if (SEND_TO_PLAY) window.location.replace(PLAY_URL);
  }, []);

  if (!SEND_TO_PLAY) return <>{children}</>;

  return (
    <View style={styles.container}>
      <BrandBackdrop />
      <View style={styles.body}>
        <AikoMark size={112} variant="glyph" />
        <Text style={styles.title}>Get Aiko on Google Play</Text>
        <Text style={styles.text}>
          On Android, Aiko works best as an app. Install it from Google Play to book deliveries, track
          your rider and get notified.
        </Text>
      </View>
      <View style={styles.actions}>
        <Button
          label="Open Google Play"
          variant="secondary"
          onPress={() => window.location.assign(PLAY_INTENT)}
        />
        <Text style={styles.hint}>Free · Your account and orders carry over.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: green[500],
    padding: spacing.xl,
    justifyContent: 'space-between',
  },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  title: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
    marginTop: spacing.base,
  },
  text: { fontSize: 15, lineHeight: 22, color: green[100], textAlign: 'center', maxWidth: 340 },
  actions: { gap: spacing.sm, paddingBottom: spacing.base },
  hint: { fontSize: 13, color: green[100], textAlign: 'center' },
});
