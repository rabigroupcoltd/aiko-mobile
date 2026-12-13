import { NavigationContainer, type LinkingOptions } from '@react-navigation/native';
import { QueryClientProvider } from '@tanstack/react-query';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AndroidStoreGate } from '@/components/AndroidStoreGate';
import { AppUpdatePrompt } from '@/components/AppUpdatePrompt';
import { queryClient } from '@/constants/queryClient';
import { useCallEvents } from '@/hooks/useCallEvents';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { useRideSocketConnection } from '@/hooks/useRideSocket';
import type { PushData } from '@/modules/notifications/notificationsTypes';
import {
  navigationRef,
  onNavigationReady,
  openDriverHome,
  openOrderChat,
  openOrderTracking,
} from '@/navigation/navigationRef';
import { RootNavigator } from '@/navigation/RootNavigator';
import { resumeRingingCall } from '@/services/calls/callController';
import { ThemeProvider, navigationThemeFor, useTheme } from '@/theme';

function routeFromNotification(data: PushData): void {
  switch (data.type) {
    case 'ORDER_AVAILABLE':
    case 'RIDE_REQUEST':
      openDriverHome();
      return;

    // Web push only; on phones calls are handled by useCallEvents.
    case 'CALL_INCOMING':
      if (data.callId) void resumeRingingCall(data.callId);
      return;

    case 'CALL_ENDED':
      if (data.orderId) openOrderTracking(data.orderId);
      return;

    case 'TRIP_MESSAGE':
      if (data.orderId) openOrderChat(data.orderId);
      return;

    case 'ORDER_RESERVED':
    case 'ORDER_PICKED_UP':
    case 'ORDER_DELIVERED':
    case 'ORDER_NO_DRIVER':
    case 'TRIP_STATUS':
    case 'TRIP_CANCELLED':
    case 'BID_ACCEPTED':
      if (data.orderId) openOrderTracking(data.orderId);
      return;

    default:
      return;
  }
}

/**
 * Web only: record each screen in the browser history, so the browser / Android
 * back button goes back one screen instead of leaving the app. Startup always
 * begins at the root (no deep-link restore): the screens depend on in-memory
 * state that a reload does not have.
 */
const WEB_LINKING: LinkingOptions<ReactNavigation.RootParamList> | undefined =
  Platform.OS === 'web' ? { prefixes: [], getInitialURL: async () => null } : undefined;

void SplashScreen.preventAutoHideAsync().catch(() => {});

function ThemedApp() {
  const { colors, scheme } = useTheme();

  usePushNotifications({ onOpen: routeFromNotification });

  useRideSocketConnection();

  useCallEvents();

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <NavigationContainer
        ref={navigationRef}
        theme={navigationThemeFor(colors)}
        linking={WEB_LINKING}
        onReady={onNavigationReady}>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <RootNavigator />
      </NavigationContainer>
      <AppUpdatePrompt />
    </View>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <QueryClientProvider client={queryClient}>
        <SafeAreaProvider>
          <ThemeProvider>
            {/* Web only: Android phones are sent to the Play Store app instead. */}
            <AndroidStoreGate>
              <ThemedApp />
            </AndroidStoreGate>
          </ThemeProvider>
        </SafeAreaProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
