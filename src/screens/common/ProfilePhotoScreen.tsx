import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback } from 'react';
import { Platform } from 'react-native';

import { SelfieCapture } from '@/components/liveness/SelfieCapture';
import AxiosWithToken from '@/constants/api_management/MyHttpHelperWithToken';
import type { AuthProfile } from '@/modules/auth/authTypes';
import {
  UpdateOnboardingManager,
  UploadOnboardingPhotoManager,
} from '@/modules/onboarding/onboardingController';
import type { ApiResponse } from '@/modules/shared/apiTypes';
import { ROUTES } from '@/navigation/routes';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/appStore';
import { useAuthStore } from '@/store/authStore';
import { createLogger } from '@/utils/logger';
import showToast from '@/utils/toast';

type Props = NativeStackScreenProps<RootStackParamList, typeof ROUTES.PROFILE_PHOTO>;

const log = createLogger('profilePhoto');

/**
 * Setting or changing the profile photo always runs the live selfie check, so
 * the photo is of the person holding the phone — not a picture of someone
 * else. Passing it stamps the account's liveness check.
 *
 * With `optional`, this is the check offered to a new customer right after
 * onboarding: they may skip it and come back here from their profile later.
 */
export function ProfilePhotoScreen({ navigation, route }: Props) {
  const optional = Boolean(route.params?.optional);
  const { uploadPhoto } = UploadOnboardingPhotoManager();
  const { updateOnboarding } = UpdateOnboardingManager();
  const setAsset = useAppStore((s) => s.setAsset);
  const setUser = useAuthStore((s) => s.setUser);

  const close = useCallback(() => {
    if (navigation.canGoBack()) navigation.goBack();
  }, [navigation]);

  const save = useCallback(
    async (uri: string) => {
      await uploadPhoto({ uri, name: `profile-${Date.now()}.jpg`, type: 'image/jpeg' });
      // Only the native blink/nod/turn check is a liveness check. The web
      // version takes a live photo but proves nothing more, so it must not
      // stamp the account as verified (that is what lets someone ride).
      if (Platform.OS !== 'web') await updateOnboarding({ livenessPassed: true });

      try {
        const response = await AxiosWithToken.get<ApiResponse<AuthProfile>>('/auth/profile');
        const { driver: _driver, onboarding: _onboarding, ...user } = response.data.data;
        setUser(user);
      } catch (error) {
        // The upload succeeded; the local copy below covers the display.
        log.warn('could not refresh the profile after a photo change', error);
      }

      await setAsset('profile', { uri, width: 0, height: 0 }).catch(() => undefined);
      showToast.success(
        optional && Platform.OS !== 'web' ? "You're verified — thanks!" : 'Profile photo updated',
      );
      close();
    },
    [close, optional, setAsset, setUser, updateOnboarding, uploadPhoto],
  );

  return (
    <SelfieCapture
      title={optional ? 'Verify it’s you' : 'New profile photo'}
      confirmLabel="Use this photo"
      onConfirm={save}
      onBack={close}
      onSkip={optional ? close : undefined}
    />
  );
}
