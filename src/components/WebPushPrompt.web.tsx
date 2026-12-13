import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Card } from '@/components/ui';
// Web-only file, so the web implementation directly (TypeScript would pick the native one).
import { enableWebPush, useWebPushState } from '@/services/pushNotifications.web';
import { makeStyles, spacing } from '@/theme';

const DISMISS_KEY = 'aiko-web-push-dismissed-at';
const DISMISS_FOR_MS = 7 * 24 * 60 * 60 * 1000;

function dismissedRecently(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY));
    return Number.isFinite(at) && Date.now() - at < DISMISS_FOR_MS;
  } catch {
    return false;
  }
}

/**
 * Asks a customer on the web app to turn on notifications, so they hear about
 * their rider, chat messages and calls with the app closed. Hidden once on,
 * when the browser cannot do it, or for a week after "Not now".
 */
export function WebPushPrompt() {
  const styles = useStyles();
  const state = useWebPushState();
  const [hidden, setHidden] = useState(dismissedRecently);

  if (hidden || state === 'on' || state === 'unsupported') return null;

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Private browsing: hide for this visit only.
    }
    setHidden(true);
  };

  if (state === 'needs-install') {
    return (
      <Card style={styles.card}>
        <Text style={styles.title}>Get updates on your iPhone</Text>
        <Text style={styles.body}>
          To be notified when your rider arrives or calls you, add Aiko to your Home Screen: tap the
          Share button, then “Add to Home Screen”, and open Aiko from there.
        </Text>
        <Button label="Got it" variant="ghost" size="sm" onPress={dismiss} />
      </Card>
    );
  }

  if (state === 'blocked') {
    return (
      <Card style={styles.card}>
        <Text style={styles.title}>Notifications are blocked</Text>
        <Text style={styles.body}>
          Allow notifications for this site in your browser settings to hear about your rider and calls
          when Aiko is closed.
        </Text>
        <Button label="Not now" variant="ghost" size="sm" onPress={dismiss} />
      </Card>
    );
  }

  return (
    <Card style={styles.card}>
      <Text style={styles.title}>Turn on notifications</Text>
      <Text style={styles.body}>
        Know when your rider is on the way, gets a message to you, or calls — even with Aiko closed.
      </Text>
      <View style={styles.actions}>
        <Button
          label="Turn on"
          size="sm"
          loading={state === 'working'}
          onPress={() => void enableWebPush()}
          style={styles.action}
        />
        <Button label="Not now" variant="ghost" size="sm" onPress={dismiss} style={styles.action} />
      </View>
    </Card>
  );
}

const useStyles = makeStyles(({ colors, type }) => ({
  card: { marginTop: spacing.md, gap: spacing.sm, backgroundColor: colors.primarySubtle },
  title: { ...type.subheading },
  body: { ...type.bodySmall, color: colors.textSecondary },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: { flex: 1 },
}));
