import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';

import { AddressSearchSheet } from '@/components/booking/AddressSearchSheet';
import { FreeRideNote, WasPrice } from '@/components/booking/FreeRide';
import { PressableScale, PulseDot } from '@/components/motion';
import { MapPanel } from '@/components/booking/MapPanel';
import { VehiclePicker } from '@/components/booking/VehiclePicker';
import { WebPushPrompt } from '@/components/WebPushPrompt';
import { AppHeader, Avatar, Button, Card, Icon, Screen } from '@/components/ui';
import { BOOKING_COPY } from '@/data/copy';
import { useRideEvents } from '@/hooks/useRideSocket';
import { useGetTrackingManager } from '@/modules/orders/ordersController';
import { useGetAllFareEstimatesManager } from '@/modules/pricing/pricingController';
import { ROUTES } from '@/navigation/routes';
import { useOpenDrawer } from '@/navigation/useAppNavigation';
import type { PassengerStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/appStore';
import { useAuthStore } from '@/store/authStore';
import { MAX_DROPOFFS, allDropoffs, useBookingStore } from '@/store/bookingStore';
import { makeStyles, spacing, useTheme } from '@/theme';
import type { Place } from '@/types/models';
import { formatNationalNumber, isValidNigerianPhone } from '@/utils/phone';

type Props = NativeStackScreenProps<
  PassengerStackParamList,
  typeof ROUTES.PASSENGER_HOME
>;

/** Which field the search sheet fills: the pickup, or drop-off number `index` (0-based). */
type SheetTarget = { kind: 'pickup' } | { kind: 'dropoff'; index: number } | null;

export function HomeScreen({ navigation }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const openDrawer = useOpenDrawer();

  const user = useAuthStore((s) => s.user);
  const localPhoto = useAppStore((s) => s.photos.profile);
  const profilePhotoUri = localPhoto?.uri ?? user?.profilePhotoUrl ?? undefined;

  const pickup = useBookingStore((s) => s.pickup);
  const dropoff = useBookingStore((s) => s.dropoff);
  const pickupPhone = useBookingStore((s) => s.pickupPhone);
  const dropoffPhone = useBookingStore((s) => s.dropoffPhone);
  const extraDropoffs = useBookingStore((s) => s.extraDropoffs);
  const vehicleType = useBookingStore((s) => s.vehicleType);
  const setPickup = useBookingStore((s) => s.setPickup);
  const setPickupPhone = useBookingStore((s) => s.setPickupPhone);
  const addDropoff = useBookingStore((s) => s.addDropoff);
  const setDropoffAt = useBookingStore((s) => s.setDropoffAt);
  const setDropoffPhoneAt = useBookingStore((s) => s.setDropoffPhoneAt);
  const removeDropoffAt = useBookingStore((s) => s.removeDropoffAt);

  // Every drop-off in delivery order; more than one makes a multi-drop booking.
  const stops = useMemo(
    () => allDropoffs({ dropoff, dropoffPhone, extraDropoffs }),
    [dropoff, dropoffPhone, extraDropoffs],
  );
  const multiDrop = stops.length > 1;
  const stopsSet = stops.every((stop) => stop.place);
  const lastStop = stopsSet ? stops[stops.length - 1].place : null;
  const description = useBookingStore((s) => s.description);
  const setDescription = useBookingStore((s) => s.setDescription);
  const setVehicleType = useBookingStore((s) => s.setVehicleType);

  const [sheet, setSheet] = useState<SheetTarget>(null);

  const { data: quotes, isFetching: quoting, isError } = useGetAllFareEstimatesManager({
    pickupLat: pickup?.lat,
    pickupLng: pickup?.lng,
    dropoffLat: lastStop?.lat,
    dropoffLng: lastStop?.lng,
    dropoffs:
      multiDrop && stopsSet ? stops.map((stop) => ({ lat: stop.place!.lat, lng: stop.place!.lng })) : undefined,
  });

  const selectedQuote = useMemo(
    () => quotes?.find((quote) => quote.vehicleType === vehicleType),
    [quotes, vehicleType],
  );

  // Admins can switch a vehicle type off: move to one that can still be booked.
  useEffect(() => {
    if (quotes?.length && !selectedQuote) setVehicleType(quotes[0].vehicleType);
  }, [quotes, selectedQuote, setVehicleType]);

  const { data: tracked, refetch: refetchTracked } = useGetTrackingManager({ refetchInterval: 60_000 });
  // Keep the "on the way" banner live instead of up to a minute stale.
  useRideEvents(
    ['ORDER_RESERVED', 'ORDER_STATUS', 'ORDER_CANCELLED', 'ORDER_NO_DRIVER'],
    () => void refetchTracked(),
  );
  const activeOrders = tracked ?? [];
  const withRider = activeOrders.filter((order) => order.driver).length;

  const hasRoute = Boolean(pickup && stopsSet);
  const phonesValid =
    isValidNigerianPhone(pickupPhone) && stops.every((stop) => isValidNigerianPhone(stop.phone));

  const ready = hasRoute && phonesValid && Boolean(selectedQuote);
  const canAddStop = stops.length < MAX_DROPOFFS && stopsSet;

  const handleSelect = (place: Place) => {
    if (sheet?.kind === 'pickup') setPickup(place);
    else if (sheet?.kind === 'dropoff') setDropoffAt(sheet.index, place);
  };

  // "Choose on map" from the map card fills the first empty field.
  const firstEmptyStop = stops.findIndex((stop) => !stop.place);

  return (
    <Screen
      scroll
      footer={
        <Button
          label={
            selectedQuote
              ? `Review order · ₦${selectedQuote.fare.toLocaleString()}`
              : 'Review order'
          }
          onPress={() => navigation.navigate(ROUTES.ORDER_REVIEW)}
          disabled={!ready}
          loading={hasRoute && quoting && !selectedQuote}
          testID="find-rider"
        />
      }>
      <AppHeader
        onMenu={openDrawer}
        trailing={<Avatar uri={profilePhotoUri} name={user?.firstName ?? undefined} size={36} />}
      />

      <Animated.Text entering={FadeInDown.springify().damping(16)} style={styles.greeting}>
        Hi {user?.firstName ?? 'there'} 👋
      </Animated.Text>
      <Animated.Text entering={FadeInDown.delay(60).springify().damping(16)} style={styles.prompt}>
        What are we delivering today?
      </Animated.Text>

      <WebPushPrompt />

      {activeOrders.length > 0 ? (
        <Animated.View entering={FadeInDown.delay(100).springify().damping(16)} layout={LinearTransition}>
          <PressableScale
            onPress={() => navigation.navigate(ROUTES.TRACK_ORDERS)}
            accessibilityRole="button"
            scaleTo={0.98}
            style={styles.trackBanner}>
            <PulseDot color={colors.primary} size={10} />
            <View style={styles.trackText}>
              <Text style={styles.trackTitle}>
                {activeOrders.length === 1
                  ? '1 order on the way'
                  : `${activeOrders.length} orders on the way`}
              </Text>
              <Text style={styles.trackBody}>
                {withRider > 0
                  ? `Watch your ${withRider === 1 ? 'rider' : 'riders'} live on the map`
                  : 'Finding you a rider…'}
              </Text>
            </View>
            <View style={styles.trackCta}>
              <Text style={styles.trackCtaText}>Track</Text>
              <Icon name="chevron-right" size={16} color={colors.primary} strokeWidth={2.6} />
            </View>
          </PressableScale>
        </Animated.View>
      ) : null}

      <Animated.View entering={FadeInDown.delay(140).springify().damping(16)}>
        <MapPanel
          pickup={pickup}
          dropoff={multiDrop ? lastStop : dropoff}
          waypoints={multiDrop ? stops.slice(0, -1).flatMap((stop) => (stop.place ? [stop.place] : [])) : undefined}
          style={styles.map}
          showUserLocation
          showLandmarks
          onPickOnMap={() =>
            navigation.navigate(
              ROUTES.MAP_PICKER,
              pickup
                ? { target: 'dropoff', index: firstEmptyStop === -1 ? 0 : firstEmptyStop }
                : { target: 'pickup' },
            )
          }
        />
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(200).springify().damping(16)} layout={LinearTransition}>
      <Card style={styles.inputs}>
        <LocationRow
          dotColor={colors.primary}
          label="Pickup"
          value={pickup?.name}
          placeholder={BOOKING_COPY.pickupPlaceholder}
          onPress={() => setSheet({ kind: 'pickup' })}
        />
        <ContactRow
          label="Pickup phone"
          placeholder="080 000 0000"
          value={pickupPhone}
          onChange={setPickupPhone}
        />
        {stops.map((stop, index) => (
          <View key={index}>
            <View style={styles.rowDivider} />
            <LocationRow
              dotColor={colors.danger}
              label={multiDrop ? `Drop-off ${index + 1}` : 'Drop-off'}
              value={stop.place?.name}
              placeholder={index === 0 ? BOOKING_COPY.searchPlaceholder : 'Where is the next stop?'}
              onPress={() => setSheet({ kind: 'dropoff', index })}
              onRemove={multiDrop ? () => removeDropoffAt(index) : undefined}
            />
            <ContactRow
              label={multiDrop ? 'Their phone' : 'Drop-off phone'}
              placeholder="080 000 0000"
              value={stop.phone}
              onChange={(next) => setDropoffPhoneAt(index, next)}
            />
          </View>
        ))}
        {canAddStop ? (
          <PressableScale
            onPress={addDropoff}
            haptic="select"
            scaleTo={0.98}
            accessibilityRole="button"
            accessibilityLabel="Add another drop-off"
            style={styles.addStop}>
            <Text style={styles.addStopPlus}>+</Text>
            <Text style={styles.addStopText}>Add another drop-off</Text>
            <Text style={styles.addStopHint}>up to {MAX_DROPOFFS}</Text>
          </PressableScale>
        ) : null}
        <View style={styles.rowDivider} />
        <DescriptionRow value={description} onChange={setDescription} />
      </Card>
      </Animated.View>

      {hasRoute ? (
        <Animated.View entering={FadeInDown.springify().damping(16)} layout={LinearTransition} style={styles.picker}>
          <Text style={styles.pickerLabel}>Choose a vehicle</Text>
          <VehiclePicker
            quotes={quotes ?? []}
            selected={vehicleType}
            onSelect={setVehicleType}
            loading={quoting}
          />
          {isError ? (
            <Text style={styles.pickerError}>
              We could not get prices. Check your connection and try again.
            </Text>
          ) : null}
        </Animated.View>
      ) : null}

      {selectedQuote ? (
        <Animated.View entering={FadeInDown.springify().damping(16)} layout={LinearTransition}>
        <Card style={styles.estimate}>
          <View style={styles.estimateItem}>
            <Text style={styles.estimateLabel}>Distance</Text>
            <Text style={styles.estimateValue}>{selectedQuote.distanceKm.toFixed(1)} km</Text>
          </View>
          <View style={styles.estimateDivider} />
          <View style={styles.estimateItem}>
            <Text style={styles.estimateLabel}>Fare</Text>
            <WasPrice originalFare={selectedQuote.originalFare} />
            <Text style={[styles.estimateValue, styles.estimateFare]}>
              ₦{selectedQuote.fare.toLocaleString()}
            </Text>
          </View>
          <View style={styles.estimateDivider} />
          <View style={styles.estimateItem}>
            <Text style={styles.estimateLabel}>Est. time</Text>
            <Text style={styles.estimateValue}>
              {Math.max(1, Math.round(selectedQuote.durationMins))} min
            </Text>
          </View>
        </Card>
        <FreeRideNote
          fare={selectedQuote.fare}
          originalFare={selectedQuote.originalFare}
          freeRidesLeft={selectedQuote.freeRidesLeft}
          style={styles.freeRide}
        />
        </Animated.View>
      ) : null}

      <AddressSearchSheet
        visible={sheet !== null}
        title={
          sheet?.kind === 'pickup'
            ? 'Where should we pick it up?'
            : multiDrop && sheet
              ? `Where is drop-off ${sheet.index + 1}?`
              : 'Where is it going?'
        }
        placeholder={
          sheet?.kind === 'pickup' ? BOOKING_COPY.pickupPlaceholder : BOOKING_COPY.searchPlaceholder
        }
        onSelect={handleSelect}
        onClose={() => setSheet(null)}
        onChooseOnMap={() => {
          if (sheet?.kind === 'pickup') navigation.navigate(ROUTES.MAP_PICKER, { target: 'pickup' });
          else if (sheet) navigation.navigate(ROUTES.MAP_PICKER, { target: 'dropoff', index: sheet.index });
        }}
      />
    </Screen>
  );
}

function LocationRow({
  dotColor,
  label,
  value,
  placeholder,
  onPress,
  onRemove,
}: {
  dotColor: string;
  label: string;
  value?: string;
  placeholder: string;
  onPress: () => void;
  /** Multi-drop: take this drop-off out of the booking. */
  onRemove?: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      haptic="select"
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value ?? placeholder}`}
      style={styles.locationRow}>
      <View style={[styles.dot, { backgroundColor: dotColor }]} />
      <View style={styles.locationBody}>
        <Text style={styles.locationLabel}>{label}</Text>
        <Text
          style={[styles.locationValue, !value && styles.locationPlaceholder]}
          numberOfLines={1}>
          {value ?? placeholder}
        </Text>
      </View>
      {onRemove ? (
        <PressableScale
          onPress={onRemove}
          haptic="select"
          accessibilityRole="button"
          accessibilityLabel={`Remove ${label}`}
          hitSlop={10}
          style={styles.removeStop}>
          <Icon name="x" size={16} color={colors.textSecondary} strokeWidth={2.4} />
        </PressableScale>
      ) : (
        <Icon name="chevron-right" size={18} color={colors.textDisabled} strokeWidth={2.2} />
      )}
    </PressableScale>
  );
}

function DescriptionRow({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();

  return (
    <View style={styles.contactRow}>
      <Text style={styles.contactLabel}>What are you sending?</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder="Optional, e.g. two cartons of frozen chicken"
        placeholderTextColor={colors.textDisabled}
        maxLength={500}
        multiline
        accessibilityLabel="What are you sending?"
        style={styles.contactInput}
      />
    </View>
  );
}

function ContactRow({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();

  const invalid = value.length >= 4 && !isValidNigerianPhone(value);

  return (
    <View style={styles.contactRow}>
      <Text style={styles.contactLabel}>{label}</Text>
      <TextInput
        value={formatNationalNumber(value)}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.textDisabled}
        keyboardType="phone-pad"
        maxLength={13}
        accessibilityLabel={label}
        style={[styles.contactInput, invalid && styles.contactInputError]}
      />
    </View>
  );
}

const useStyles = makeStyles(({ colors, type }) => ({
  greeting: { ...type.title },
  prompt: { ...type.bodySmall, marginTop: spacing.xxs, marginBottom: spacing.base },
  map: { height: 250, marginBottom: spacing.base },
  trackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    marginBottom: spacing.base,
    borderRadius: 14,
    backgroundColor: colors.primarySubtle,
    borderWidth: 1,
    borderColor: colors.primaryLight,
  },
  trackText: { flex: 1, gap: 2 },
  trackTitle: { ...type.subheading, fontSize: 15 },
  trackBody: type.caption,
  trackCta: { flexDirection: 'row', alignItems: 'center' },
  trackCtaText: { ...type.subheading, fontSize: 14, color: colors.primary },
  inputs: { padding: 0, overflow: 'hidden' },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.base,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  locationBody: { flex: 1, gap: 1 },
  locationLabel: { ...type.caption },
  locationValue: { ...type.body, fontSize: 15 },
  locationPlaceholder: { color: colors.textDisabled },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingBottom: spacing.md,
    paddingLeft: 42,
    paddingRight: spacing.base,
  },
  contactLabel: { ...type.caption, width: 92 },
  contactInput: {
    flex: 1,
    ...type.body,
    fontSize: 15,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  contactInputError: { borderBottomColor: colors.danger },
  addStop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingLeft: 42,
    paddingRight: spacing.base,
  },
  addStopPlus: { ...type.subheading, fontSize: 18, lineHeight: 20, color: colors.primary },
  addStopText: { ...type.subheading, fontSize: 14, color: colors.primary, flex: 1 },
  addStopHint: { ...type.caption },
  removeStop: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.divider,
    marginLeft: 42,
  },
  picker: { marginTop: spacing.base, gap: spacing.xs },
  pickerLabel: { ...type.label },
  pickerError: { ...type.caption, color: colors.danger },
  estimate: {
    flexDirection: 'row',
    marginTop: spacing.base,
    alignItems: 'center',
  },
  estimateItem: { flex: 1, alignItems: 'center', gap: 2 },
  estimateLabel: { ...type.caption },
  estimateValue: { ...type.subheading, fontSize: 15 },
  estimateFare: { color: colors.primary },
  freeRide: { marginTop: spacing.sm },
  estimateDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    backgroundColor: colors.divider,
    marginHorizontal: spacing.sm,
  },
}));
