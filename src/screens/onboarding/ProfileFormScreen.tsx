import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { View } from 'react-native';

import {
  AppHeader,
  Button,
  PhoneInput,
  Screen,
  StepDots,
  TextField,
} from '@/components/ui';
import { UpdateOnboardingManager } from '@/modules/onboarding/onboardingController';
import { onboardingStepRoute, ROUTES } from '@/navigation/routes';
import type { OnboardingStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/appStore';
import { useAuthStore } from '@/store/authStore';
import { ONBOARDING_TOTAL_STEPS } from '@/store/selectors';
import { isValidNigerianPhone, toE164, toNationalNumber } from '@/utils/phone';

type Props = NativeStackScreenProps<
  OnboardingStackParamList,
  typeof ROUTES.PROFILE_FORM
>;

interface Errors {
  email?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
}

export function ProfileFormScreen({ navigation }: Props) {
  const user = useAuthStore((s) => s.user);
  const googleAccount = useAppStore((s) => s.googleAccount);
  const { updateOnboarding } = UpdateOnboardingManager();

  const [firstName, setFirstName] = useState(
    user?.firstName ?? googleAccount?.givenName ?? ''
  );
  const [lastName, setLastName] = useState(
    user?.lastName ?? googleAccount?.familyName ?? ''
  );
  const [email, setEmail] = useState(user?.email ?? googleAccount?.email ?? '');
  const [phone, setPhone] = useState(toNationalNumber(user?.phone ?? ''));
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const validate = (): Errors => {
    const next: Errors = {};

    if (!firstName.trim()) next.firstName = 'Enter your first name.';
    if (!lastName.trim()) next.lastName = 'Enter your last name.';

    if (!email.trim()) next.email = 'Enter your email address.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      next.email = "That doesn't look like a valid email.";

    if (!isValidNigerianPhone(phone)) next.phone = 'Enter a valid Nigerian mobile number.';

    return next;
  };

  const handleContinue = async () => {
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      const state = await updateOnboarding({
        email: email.trim(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: toE164(phone),
      });
      const next = onboardingStepRoute(state.resumeStep);
      if (next) navigation.navigate(next);
    } catch {
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      scroll
      keyboardAvoiding
      footer={<Button label="Continue" onPress={handleContinue} testID="profile-continue" />}>
      <AppHeader
        title="Tell us about you"
        subtitle="This is how riders and customers will recognise you, and your rider will use your number to reach you about a trip."
        trailing={<StepDots total={ONBOARDING_TOTAL_STEPS} current={0} />}
      />

      <View>
        <TextField
          label="First name"
          value={firstName}
          onChangeText={setFirstName}
          error={errors.firstName}
          placeholder="Amina"
          autoCapitalize="words"
          textContentType="givenName"
        />
        <TextField
          label="Last name"
          value={lastName}
          onChangeText={setLastName}
          error={errors.lastName}
          placeholder="Yakubu"
          autoCapitalize="words"
          textContentType="familyName"
        />
        <TextField
          label="Email address"
          value={email}
          onChangeText={setEmail}
          error={errors.email}
          placeholder="amina@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="emailAddress"
        />
        <PhoneInput
          value={phone}
          onChange={(next) => {
            setPhone(next);
            if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
          }}
          error={errors.phone}
        />
      </View>
    </Screen>
  );
}
