import { FlatList, Modal, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PressableScale, Shimmer } from '@/components/motion';
import { Avatar, Button, EmptyState, Icon } from '@/components/ui';
import { useGetPreviousRidersManager } from '@/modules/orders/ordersController';
import type { PreviousRider } from '@/modules/orders/ordersTypes';
import type { VehicleType } from '@/modules/shared/apiTypes';
import { makeStyles, screenGutter, spacing, useTheme } from '@/theme';

interface PreviousRiderSheetProps {
  visible: boolean;
  vehicleType: VehicleType;
  pickup: { lat: number; lng: number };
  selectedId?: string;
  onSelect: (rider: PreviousRider) => void;
  onClose: () => void;
}

/** Riders this customer has used before who are online now. */
export function PreviousRiderSheet({
  visible,
  vehicleType,
  pickup,
  selectedId,
  onSelect,
  onClose,
}: PreviousRiderSheetProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { data: riders, isLoading, isError, refetch } = useGetPreviousRidersManager({
    vehicleType,
    pickupLat: pickup.lat,
    pickupLng: pickup.lng,
    enabled: visible,
  });

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <PressableScale onPress={onClose} hitSlop={12} accessibilityLabel="Close" style={styles.side}>
            <Icon name="x" size={22} color={colors.text} />
          </PressableScale>
          <Text style={styles.title}>Your previous riders</Text>
          <View style={styles.side} />
        </View>
        <Text style={styles.hint}>Riders you have used before who are online now.</Text>

        {isLoading ? (
          <View style={styles.loading} accessibilityLabel="Loading riders">
            {[0, 1, 2].map((i) => (
              <Shimmer key={i} width="100%" height={56} />
            ))}
          </View>
        ) : (
          <FlatList
            data={riders ?? []}
            keyExtractor={(rider) => rider.driverId}
            contentContainerStyle={styles.list}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            renderItem={({ item }) => (
              <RiderRow rider={item} selected={item.driverId === selectedId} onPress={() => onSelect(item)} />
            )}
            ListEmptyComponent={
              isError ? (
                <EmptyState
                  icon="📡"
                  title="We could not load your riders"
                  body="Check your connection and try again."
                  action={<Button label="Try again" onPress={() => void refetch()} />}
                />
              ) : (
                <EmptyState
                  icon="🛵"
                  title="None of your riders are online"
                  body="Riders who have delivered for you show here when they are free. We can still find you another rider."
                />
              )
            }
          />
        )}
      </SafeAreaView>
    </Modal>
  );
}

function RiderRow({
  rider,
  selected,
  onPress,
}: {
  rider: PreviousRider;
  selected: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const name = rider.name ?? 'Rider';
  const vehicle = [rider.vehicleColor, rider.vehicleModel, rider.vehiclePlate].filter(Boolean).join(' · ');
  const facts = [
    rider.rating > 0 ? `★ ${rider.rating.toFixed(1)}` : null,
    `${rider.tripsTogether} ${rider.tripsTogether === 1 ? 'trip' : 'trips'} with you`,
    rider.distanceKm != null ? `${rider.distanceKm.toFixed(1)} km away` : null,
    rider.held > 0 ? 'On another delivery' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      scaleTo={0.98}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${name}, ${facts}`}
      style={styles.row}>
      <Avatar name={name} size={44} />
      <View style={styles.body}>
        <Text style={styles.name}>{name}</Text>
        {vehicle ? <Text style={styles.meta}>{vehicle}</Text> : null}
        <Text style={styles.meta}>{facts}</Text>
      </View>
      <Icon
        name={selected ? 'check' : 'chevron-right'}
        size={18}
        color={selected ? colors.primary : colors.textDisabled}
        strokeWidth={2.4}
      />
    </PressableScale>
  );
}

const useStyles = makeStyles(({ colors, type }) => ({
  container: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: screenGutter,
    paddingVertical: spacing.md,
  },
  side: { width: 32 },
  title: type.subheading,
  hint: { ...type.caption, paddingHorizontal: screenGutter, paddingBottom: spacing.sm },
  loading: { gap: spacing.md, paddingHorizontal: screenGutter, paddingTop: spacing.sm },
  list: { paddingHorizontal: screenGutter, paddingBottom: spacing.xxl },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.divider, marginLeft: 56 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  body: { flex: 1, gap: 2 },
  name: { ...type.body, fontWeight: '600' },
  meta: type.caption,
}));
