import { useCallback } from 'react';
import { Alert, Linking, Platform } from 'react-native';

import { SwitchModeManager, useOnboardingState } from '@/modules/onboarding/onboardingController';
import type { AccountType } from '@/modules/shared/apiTypes';
import { openSelfieCheck } from '@/navigation/navigationRef';
import { stopBackgroundLocation } from '@/services/backgroundLocation';
import { haptics } from '@/utils/haptics';
import showToast from '@/utils/toast';

const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.nuriq.aiko';

export type ModeTarget = {
  accountType: AccountType;
  /** What the switch row says, given where the user stands. */
  title: string;
  subtitle: string;
};

/**
 * Switching between ordering and riding. One person can do both: a rider can
 * send their own parcel, and a customer can apply to ride. The first switch to
 * riding starts the rider application (documents, then admin approval).
 */
export function useSwitchMode() {
  const onboarding = useOnboardingState();
  const { switchMode, isLoading } = SwitchModeManager();

  const isRider = onboarding?.accountType === 'RIDER';
  const status = onboarding?.driver.status ?? 'NOT_APPLICABLE';

  const target: ModeTarget = isRider
    ? {
        accountType: 'PASSENGER',
        title: 'Switch to ordering',
        subtitle: 'Send a package yourself',
      }
    : status === 'APPROVED'
      ? { accountType: 'RIDER', title: 'Switch to riding', subtitle: 'Go online and take orders' }
      : status === 'PENDING'
        ? { accountType: 'RIDER', title: 'Rider application', subtitle: 'Waiting for approval' }
        : status === 'REJECTED'
          ? { accountType: 'RIDER', title: 'Rider application', subtitle: 'Needs changes — tap to update' }
          : { accountType: 'RIDER', title: 'Become a rider', subtitle: 'Earn with your bike or keke' };

  const perform = useCallback(
    async (accountType: AccountType) => {
      try {
        const next = await switchMode(accountType);
        haptics.success();
        if (accountType === 'PASSENGER') {
          // Ordering mode must not keep reporting the user's location.
          await stopBackgroundLocation();
          showToast.success("You're in ordering mode");
        } else if (next.driver.status === 'APPROVED') {
          showToast.success("You're in rider mode — go online to get orders");
        }
        return true;
      } catch (e: any) {
        haptics.error();
        Alert.alert("Couldn't switch", e?.message || 'Please try again.');
        return false;
      }
    },
    [switchMode],
  );

  /** Asks first where the switch has consequences, then switches. */
  const requestSwitch = useCallback(() => {
    if (target.accountType === 'PASSENGER') {
      Alert.alert(
        'Switch to ordering?',
        "You'll go offline and stop getting delivery requests. Switch back any time from the menu.",
        [
          { text: 'Stay riding', style: 'cancel' },
          { text: 'Switch', onPress: () => void perform('PASSENGER') },
        ],
      );
      return;
    }

    // Rider sign-up needs the phone's document scanner and the liveness check,
    // neither of which runs in a browser. Send web users to the Android app.
    if (Platform.OS === 'web') {
      Alert.alert(
        'Ride with Aiko on Android',
        'Signing up as a rider needs the Aiko app on an Android phone, so we can scan your documents and check your selfie. Get it from Google Play.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Get the app', onPress: () => void Linking.openURL(PLAY_STORE_URL) },
        ],
      );
      return;
    }

    // Riding needs the selfie check, which customers may have skipped.
    if (!onboarding?.requirements.liveness) {
      Alert.alert(
        'First, a quick selfie check',
        'Every rider passes a short selfie check so customers know who is coming. It takes about 10 seconds. Then you can start your rider application.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Take selfie', onPress: () => openSelfieCheck() },
        ],
      );
      return;
    }

    if (status === 'NOT_APPLICABLE' || status === 'NOT_SUBMITTED') {
      Alert.alert(
        'Become an Aiko rider',
        "You'll scan your national ID and vehicle plate, and add your driver's licence if you have one. Our team reviews them and lets you know when you can start riding. You can keep ordering while you wait.",
        [
          { text: 'Not now', style: 'cancel' },
          { text: "Let's go", onPress: () => void perform('RIDER') },
        ],
      );
      return;
    }

    void perform('RIDER');
  }, [onboarding?.requirements.liveness, perform, status, target.accountType]);

  return { target, requestSwitch, switchTo: perform, switching: isLoading, isRider, status };
}
