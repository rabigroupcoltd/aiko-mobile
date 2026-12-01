import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Alert, Linking, Platform, Text, View } from 'react-native';

import { AppHeader, Button, Screen, SelectableCard, StepDots } from '@/components/ui';
import { UpdateOnboardingManager } from '@/modules/onboarding/onboardingController';
import { openSelfieCheck } from '@/navigation/navigationRef';
import { onboardingStepRoute, ROUTES } from '@/navigation/routes';
import type { OnboardingStackParamList } from '@/navigation/types';
import { ONBOARDING_TOTAL_STEPS } from '@/store/selectors';
import { makeStyles, radius, spacing } from '@/theme';
import type { Role } from '@/types/models';

type Props = NativeStackScreenProps<OnboardingStackParamList, typeof ROUTES.USER_TYPE>;

export function UserTypeScreen({ navigation }: Props) {
  const styles = useStyles();
  const { updateOnboarding } = UpdateOnboardingManager();
  const [selected, setSelected] = useState<Role | null>(null);
  const [saving, setSaving] = useState(false);

  const handleContinue = async () => {
    if (!selected) return;

    // Rider sign-up needs the Android app (document scanner + liveness check).
    if (selected === 'rider' && Platform.OS === 'web') {
      Alert.alert(
        'Ride with Aiko on Android',
        'Signing up as a rider needs the Aiko app on an Android phone, so we can scan your documents and check your selfie. You can still order here.',
        [
          { text: 'OK', style: 'cancel' },
          {
            text: 'Get the app',
            onPress: () => void Linking.openURL('https://play.google.com/store/apps/details?id=com.nuriq.aiko'),
          },
        ],
      );
      return;
    }

    setSaving(true);
    try {
      const state = await updateOnboarding({ accountType: selected === 'rider' ? 'RIDER' : 'PASSENGER' });

      if (selected === 'rider') {
        // Riders must pass the selfie check before sending documents.
        const next = onboardingStepRoute(state.resumeStep);
        if (next && next !== ROUTES.USER_TYPE) navigation.navigate(next);
      } else if (!state.requirements.liveness) {
        // Customers are done and land in the app; offer the check, skippable.
        openSelfieCheck({ optional: true });
      }
    } catch {
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      scroll
      footer={
        <Button
          label="Continue"
          onPress={handleContinue}
          disabled={!selected}
          loading={saving}
        />
      }>
      <AppHeader
        onBack={() => navigation.goBack()}
        title="How will you use Aiko?"
        subtitle="You can switch this later in your settings."
        trailing={<StepDots total={ONBOARDING_TOTAL_STEPS} current={1} />}
      />

      <View style={styles.cards}>
        <SelectableCard
          icon="🧍"
          title="Customer"
          description="Send parcels and book bikes and keke around Minna."
          selected={selected === 'passenger'}
          onPress={() => setSelected('passenger')}
          testID="user-type-passenger"
        />
        <SelectableCard
          icon="🏍️"
          title="Rider"
          description="Earn by delivering parcels and carrying customers."
          meta="Selfie check and ID required"
          selected={selected === 'rider'}
          onPress={() => setSelected('rider')}
          testID="user-type-rider"
        />
      </View>

      {selected === 'rider' ? (
        <View style={styles.note}>
          <Text style={styles.noteTitle}>What you&apos;ll need</Text>
          <Text style={styles.noteBody}>
            A quick selfie check, then your NIN slip or National ID card, your bike or keke, and its plate number. A
            driver&apos;s licence helps but is optional. It takes about five minutes, and you can
            keep booking rides while we review it.
          </Text>
        </View>
      ) : null}
    </Screen>
  );
}

const useStyles = makeStyles(({ colors, type }) => ({
  cards: { gap: spacing.md },
  note: {
    marginTop: spacing.lg,
    padding: spacing.base,
    backgroundColor: colors.primarySubtle,
    borderRadius: radius.base,
    gap: spacing.xs,
  },
  noteTitle: { ...type.label, color: colors.primaryDarker },
  noteBody: type.bodySmall,
}));
