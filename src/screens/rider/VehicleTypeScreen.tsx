import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { View } from 'react-native';

import { AppHeader, Button, Screen, SelectableCard } from '@/components/ui';
import { VEHICLE_TYPES, toApiVehicleType } from '@/data/vehicleTypes';
import { useGetPricingRulesManager } from '@/modules/pricing/pricingController';
import { ROUTES } from '@/navigation/routes';
import type { RiderStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/appStore';
import { makeStyles, spacing } from '@/theme';

type Props = NativeStackScreenProps<RiderStackParamList, typeof ROUTES.VEHICLE_TYPE>;

export function VehicleTypeScreen({ navigation }: Props) {
  const styles = useStyles();
  const vehicleType = useAppStore((s) => s.documents.vehicleType);
  const setVehicleType = useAppStore((s) => s.setVehicleType);

  // Admins can switch a vehicle type off. If the list cannot be loaded, offer
  // them all: the server still refuses a sign-up with one that is off.
  const { data: rules, isLoading } = useGetPricingRulesManager({ activeOnly: true });
  const options = VEHICLE_TYPES.filter(
    (v) => !rules || rules.some((rule) => rule.vehicleType === toApiVehicleType(v.id)),
  );
  const canContinue = !isLoading && options.some((v) => v.id === vehicleType);

  return (
    <Screen
      scroll
      footer={
        <Button
          label="Continue"
          onPress={() => navigation.navigate(ROUTES.VEHICLE_DETAILS)}
          loading={isLoading}
          disabled={!canContinue}
        />
      }>
      <AppHeader
        onBack={() => navigation.goBack()}
        title="What do you ride?"
        subtitle="Step 3 of 5 · Rider verification"
      />

      <View style={styles.cards}>
        {(isLoading ? [] : options).map((v) => (
          <SelectableCard
            key={v.id}
            icon={v.emoji}
            title={`${v.label} · ${v.localName}`}
            description={v.description}
            meta={v.capacity}
            selected={vehicleType === v.id}
            onPress={() => setVehicleType(v.id)}
          />
        ))}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  cards: { gap: spacing.md },
}));
