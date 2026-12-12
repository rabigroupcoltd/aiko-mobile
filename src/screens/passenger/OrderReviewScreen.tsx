import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Fragment, useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { FreeRideNote, WasPrice } from '@/components/booking/FreeRide';
import { MapPanel } from '@/components/booking/MapPanel';
import { CountUpText } from '@/components/motion';
import { Button, Card, Chip, Screen } from '@/components/ui';
import { describeVehicle } from '@/data/vehicleTypes';
import { CreateOrderManager } from '@/modules/orders/ordersController';
import { useGetFareEstimateManager } from '@/modules/pricing/pricingController';
import { ROUTES } from '@/navigation/routes';
import type { PassengerStackParamList } from '@/navigation/types';
import { allDropoffs, useBookingStore } from '@/store/bookingStore';
import { makeStyles, spacing, useTheme } from '@/theme';
import { haptics } from '@/utils/haptics';
import { formatE164ForDisplay, toE164 } from '@/utils/phone';
import showToast from '@/utils/toast';

type Props = NativeStackScreenProps<PassengerStackParamList, typeof ROUTES.ORDER_REVIEW>;

export function OrderReviewScreen({ navigation }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();

  const pickup = useBookingStore((s) => s.pickup);
  const dropoff = useBookingStore((s) => s.dropoff);
  const pickupPhone = useBookingStore((s) => s.pickupPhone);
  const dropoffPhone = useBookingStore((s) => s.dropoffPhone);
  const extraDropoffs = useBookingStore((s) => s.extraDropoffs);
  const description = useBookingStore((s) => s.description);
  const vehicleType = useBookingStore((s) => s.vehicleType);
  const confirmBooking = useBookingStore((s) => s.confirmBooking);

  const { createOrder } = CreateOrderManager();
  const [confirming, setConfirming] = useState(false);

  // Every drop-off in delivery order; only complete ones (Home checks they all are).
  const stops = useMemo(
    () =>
      allDropoffs({ dropoff, dropoffPhone, extraDropoffs }).flatMap((stop) =>
        stop.place ? [{ place: stop.place, phone: stop.phone }] : [],
      ),
    [dropoff, dropoffPhone, extraDropoffs],
  );
  const multiDrop = stops.length > 1;
  const last = stops[stops.length - 1]?.place ?? null;

  const { data: quote, isFetching: quoting } = useGetFareEstimateManager({
    vehicleType,
    pickupLat: pickup?.lat,
    pickupLng: pickup?.lng,
    dropoffLat: last?.lat,
    dropoffLng: last?.lng,
    dropoffs: multiDrop ? stops.map((s) => ({ lat: s.place.lat, lng: s.place.lng })) : undefined,
  });

  const handleConfirm = useCallback(async () => {
    if (!pickup || !last || confirming) return;
    setConfirming(true);
    haptics.commit();

    try {
      const order = await createOrder({
        vehicleType,
        pickupLocation: pickup.name,
        dropoffLocation: last.name,
        pickupLat: pickup.lat,
        pickupLng: pickup.lng,
        dropoffLat: last.lat,
        dropoffLng: last.lng,
        description: description.trim() || undefined,
        pickupPhone: toE164(pickupPhone),
        dropoffPhone: toE164(stops[0].phone),
        ...(multiDrop
          ? {
              dropoffs: stops.map((s) => ({
                location: s.place.name,
                lat: s.place.lat,
                lng: s.place.lng,
                phone: toE164(s.phone),
              })),
            }
          : {}),
        paymentMethod: 'CASH',
        dispatch: true,
      });

      confirmBooking(order.id);
      navigation.replace(ROUTES.RIDER_FOUND, { orderId: order.id });
    } catch (e: any) {
      haptics.error();
      showToast.error(e?.message ?? 'We could not place your order. Please try again.');
      setConfirming(false);
    }
  }, [
    pickup,
    last,
    stops,
    multiDrop,
    pickupPhone,
    description,
    vehicleType,
    confirming,
    createOrder,
    confirmBooking,
    navigation,
  ]);

  if (!pickup || !last) {
    return (
      <Screen>
        <View style={styles.empty}>
          <Text style={styles.emptyText}>We lost your order details. Let us start again.</Text>
          <Button label="Start again" onPress={() => navigation.navigate(ROUTES.PASSENGER_HOME)} />
        </View>
      </Screen>
    );
  }

  const vehicle = describeVehicle(vehicleType);
  const total = quote?.fare ?? 0;

  return (
    <Screen
      scroll
      footer={
        <View style={styles.footer}>
          <Button
            label={quote ? `Find a rider · ₦${total.toLocaleString()}` : 'Find a rider'}
            onPress={handleConfirm}
            loading={confirming || quoting}
            disabled={!quote || confirming}
            testID="confirm-order"
          />
          <Button
            label="Edit details"
            variant="ghost"
            onPress={() => navigation.goBack()}
            disabled={confirming}
          />
        </View>
      }>
      <Animated.Text entering={FadeInDown.springify().damping(16)} style={styles.title}>
        Check your order
      </Animated.Text>
      <Animated.Text entering={FadeInDown.delay(60).springify().damping(16)} style={styles.subtitle}>
        Riders only see it after you tap Find a rider.
      </Animated.Text>

      <Animated.View entering={FadeInDown.delay(120).springify().damping(16)}>
        <MapPanel
          pickup={pickup}
          dropoff={last}
          waypoints={multiDrop ? stops.slice(0, -1).map((s) => s.place) : undefined}
          style={styles.map}
        />
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(180).springify().damping(16)}>
      <Card style={styles.section}>
        <Leg
          dotColor={colors.primary}
          label="Pickup"
          value={pickup.name}
          phone={pickupPhone}
        />
        {stops.map((stop, index) => (
          <Fragment key={index}>
            <View style={styles.connector} />
            <Leg
              dotColor={colors.danger}
              label={multiDrop ? `Drop-off ${index + 1}` : 'Drop-off'}
              value={stop.place.name}
              phone={stop.phone}
            />
          </Fragment>
        ))}
      </Card>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(240).springify().damping(16)}>
      <Card style={styles.section}>
        <View style={styles.vehicleRow}>
          <Chip label={`${vehicle.emoji} ${vehicle.label}`} tone="brand" />
          <Text style={styles.vehicleHint}>{vehicle.localName}</Text>
        </View>

        <PriceRow label="Base fare" value={quote?.breakdown.baseFare} />
        <PriceRow label="Distance" value={quote?.breakdown.distanceCharge} />
        <PriceRow label="Time" value={quote?.breakdown.timeCharge} />
        {quote?.breakdown.bookingFee ? (
          <PriceRow label="Booking fee" value={quote.breakdown.bookingFee} />
        ) : null}
        {quote && quote.breakdown.surgeMultiplier > 1 ? (
          <PriceRow label="Surge" value={`×${quote.breakdown.surgeMultiplier}`} raw />
        ) : null}

        <View style={styles.totalDivider} />

        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>{multiDrop ? `Distance (${stops.length} drop-offs)` : 'Distance'}</Text>
          <Text style={styles.metaValue}>{(quote?.distanceKm ?? 0).toFixed(1)} km</Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>Estimated time</Text>
          <Text style={styles.metaValue}>
            {Math.max(1, Math.round(quote?.durationMins ?? 0))} min
          </Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.metaLabel}>Payment</Text>
          <Text style={styles.metaValue}>Cash on pickup</Text>
        </View>

        {quote?.originalFare != null ? (
          <PriceRow
            label="Platform fee (free ride)"
            value={`−₦${(quote.originalFare - quote.fare).toLocaleString()}`}
            raw
          />
        ) : null}

        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <View style={styles.totalAmounts}>
            <WasPrice originalFare={quote?.originalFare} style={styles.totalWas} />
            <CountUpText
              value={total}
              format={(n) => `₦${Math.round(n).toLocaleString()}`}
              style={styles.totalValue}
            />
          </View>
        </View>
      </Card>
      {quote ? (
        <FreeRideNote
          fare={quote.fare}
          originalFare={quote.originalFare}
          freeRidesLeft={quote.freeRidesLeft}
          style={styles.section}
        />
      ) : null}
      </Animated.View>
    </Screen>
  );
}

function Leg({
  dotColor,
  label,
  value,
  phone,
}: {
  dotColor: string;
  label: string;
  value: string;
  phone: string;
}) {
  const styles = useStyles();
  return (
    <View style={styles.leg}>
      <View style={[styles.legDot, { backgroundColor: dotColor }]} />
      <View style={styles.legBody}>
        <Text style={styles.legLabel}>{label}</Text>
        <Text style={styles.legValue}>{value}</Text>
        <Text style={styles.legPhone}>{formatE164ForDisplay(phone)}</Text>
      </View>
    </View>
  );
}

function PriceRow({
  label,
  value,
  raw,
}: {
  label: string;
  value: number | string | undefined;
  raw?: boolean;
}) {
  const styles = useStyles();
  if (value == null) return null;

  return (
    <View style={styles.priceRow}>
      <Text style={styles.priceLabel}>{label}</Text>
      <Text style={styles.priceValue}>
        {raw ? value : `₦${Math.round(Number(value)).toLocaleString()}`}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors, type }) => ({
  title: { ...type.title },
  subtitle: { ...type.bodySmall, marginTop: spacing.xxs, marginBottom: spacing.base },
  map: { height: 180, marginBottom: spacing.base },
  section: { gap: spacing.sm, marginBottom: spacing.base },

  leg: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  legDot: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
  legBody: { flex: 1, gap: 1 },
  legLabel: { ...type.caption },
  legValue: { ...type.body, fontSize: 15 },
  legPhone: { ...type.caption, color: colors.textMuted },
  connector: { width: 2, height: 18, backgroundColor: colors.border, marginLeft: 4 },

  vehicleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  vehicleHint: { ...type.caption },

  priceRow: { flexDirection: 'row', justifyContent: 'space-between' },
  priceLabel: { ...type.bodySmall },
  priceValue: { ...type.bodySmall, fontWeight: '600' },
  totalDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.divider,
    marginVertical: spacing.xs,
  },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between' },
  metaLabel: { ...type.caption },
  metaValue: { ...type.caption, color: colors.text, fontWeight: '600' },

  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.sm,
    marginTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  totalLabel: { ...type.subheading },
  totalAmounts: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  totalWas: { fontSize: 14 },
  totalValue: { ...type.heading, fontSize: 20, color: colors.primary },

  footer: { gap: spacing.sm },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.base },
  emptyText: { ...type.body },
}));
