import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { PickerMap } from '@/components/booking/pickerMap/PickerMap';
import type { LatLng, PickerMapHandle } from '@/components/booking/pickerMap/types';
import { PressableScale } from '@/components/motion';
import { Button, Icon } from '@/components/ui';
import { MINNA_CENTER } from '@/config/env';
import { useCurrentLocation } from '@/hooks/useCurrentLocation';
import { CreateAddressManager } from '@/modules/addresses/addressesController';
import {
  placeFromPin,
  reverseGeocode,
  useLandmarks,
  type ReversePlace,
} from '@/modules/addresses/mapPlacesController';
import { ROUTES } from '@/navigation/routes';
import type { PassengerStackParamList } from '@/navigation/types';
import { useBookingStore } from '@/store/bookingStore';
import { green, makeStyles, radius, shadows, spacing, useTheme } from '@/theme';
import { createLogger } from '@/utils/logger';

type Props = NativeStackScreenProps<PassengerStackParamList, typeof ROUTES.MAP_PICKER>;

const log = createLogger('mapPicker');

/** Close enough to pick out single houses; pinch in further to see roofs. */
const PICK_ZOOM = 18;
/** Wait for the map to settle before naming the spot under the pin. */
const SETTLE_MS = 350;

type LookupState = 'moving' | 'loading' | 'ready' | 'error';

/**
 * Drag the map under a fixed pin; the spot is named automatically. The map
 * opens on Google satellite photos: where houses have no numbers, people find
 * their own roof and drop the pin on it. The name is editable — "Blue gate
 * opposite the mosque" is what gets a rider to the door.
 */
export function MapPickerScreen({ navigation, route }: Props) {
  const { target, index: dropoffIndex = 0 } = route.params;
  const styles = useStyles();
  const { colors } = useTheme();
  const mapRef = useRef<PickerMapHandle>(null);
  const insets = useSafeAreaInsets();
  const [sheetHeight, setSheetHeight] = useState(0);
  const [satellite, setSatellite] = useState(true);
  const [canSatellite, setCanSatellite] = useState(false);

  const existing = useBookingStore((s) =>
    target === 'pickup'
      ? s.pickup
      : dropoffIndex === 0
        ? s.dropoff
        : (s.extraDropoffs[dropoffIndex - 1]?.place ?? null),
  );
  const setPickup = useBookingStore((s) => s.setPickup);
  const setDropoffAt = useBookingStore((s) => s.setDropoffAt);
  const multiDrop = useBookingStore((s) => s.extraDropoffs.length > 0);
  const { createAddress } = CreateAddressManager();

  const here = useCurrentLocation({ prompt: true });
  const start = useMemo(
    () => existing ?? here.coords ?? { lat: MINNA_CENTER.latitude, lng: MINNA_CENTER.longitude },
    // The opening view only; later location fixes don't yank the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [center, setCenter] = useState(start);
  const [pin, setPin] = useState<ReversePlace | null>(null);
  const [name, setName] = useState('');
  const [nameEdited, setNameEdited] = useState(false);
  const [lookup, setLookup] = useState<LookupState>('loading');
  const requestId = useRef(0);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data: landmarks } = useLandmarks(center);

  // First location fix after opening with nothing set: go there once.
  const centredOnUser = useRef(Boolean(existing));
  useEffect(() => {
    if (centredOnUser.current || !here.coords) return;
    centredOnUser.current = true;
    mapRef.current?.flyTo(here.coords.lat, here.coords.lng, PICK_ZOOM);
    // A code-driven move is not reported as a move; name the new spot here.
    setCenter(here.coords);
    void resolve(here.coords.lat, here.coords.lng);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here.coords]);

  const resolve = useCallback(async (lat: number, lng: number) => {
    const id = ++requestId.current;
    setLookup('loading');
    try {
      const found = await reverseGeocode(lat, lng);
      if (id !== requestId.current) return; // the map moved again meanwhile
      setPin(found);
      setName((current) => (nameEdited ? current : found.name));
      setLookup('ready');
    } catch (error) {
      if (id !== requestId.current) return;
      log.warn('reverse geocode failed', error);
      setPin({
        name: 'Pinned location',
        address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        lat,
        lng,
        placeId: null,
        source: 'coordinates',
      });
      setLookup('error');
    }
  }, [nameEdited]);

  // Name the opening spot straight away.
  useEffect(() => {
    void resolve(start.lat, start.lng);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The pin lifts while the map moves and drops when it settles.
  const lift = useSharedValue(0);
  const pinStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -lift.value * 14 }] }));
  const shadowStyle = useAnimatedStyle(() => ({ opacity: 0.35 - lift.value * 0.2, transform: [{ scale: 1 - lift.value * 0.3 }] }));

  const onMoveStart = useCallback(() => {
    requestId.current += 1;
    setLookup('moving');
    setNameEdited(false);
    lift.value = withTiming(1, { duration: 120 });
  }, [lift]);

  const onMoveEnd = useCallback(
    ({ lat, lng }: LatLng) => {
      lift.value = withSpring(0, { damping: 12, stiffness: 220 });
      setCenter({ lat, lng });
      if (settleTimer.current) clearTimeout(settleTimer.current);
      settleTimer.current = setTimeout(() => void resolve(lat, lng), SETTLE_MS);
    },
    [lift, resolve],
  );

  useEffect(() => () => {
    if (settleTimer.current) clearTimeout(settleTimer.current);
  }, []);

  const goToMe = useCallback(async () => {
    const me = await here.locate();
    if (!me) return;
    mapRef.current?.flyTo(me.lat, me.lng, PICK_ZOOM);
    // A code-driven move is not reported as a move; name the new spot here.
    setCenter(me);
    void resolve(me.lat, me.lng);
  }, [here, resolve]);

  const confirm = useCallback(() => {
    if (!pin) return;
    const place = placeFromPin(pin, name);
    if (target === 'pickup') setPickup(place);
    else setDropoffAt(dropoffIndex, place);

    // Saved to the user's own places only: no placeId, so a personal name
    // like "my gate" never becomes a public landmark.
    createAddress({
      name: place.name,
      address: place.address,
      latitude: place.lat,
      longitude: place.lng,
    }).catch(() => undefined);

    navigation.goBack();
  }, [createAddress, dropoffIndex, name, navigation, pin, setDropoffAt, setPickup, target]);

  const isPickup = target === 'pickup';
  const busy = lookup === 'moving' || lookup === 'loading';

  return (
    <View style={styles.container}>
      {/* The map stops above the details card, so the pin (the centre of the
          visible map) is never hidden and the map's logo stays in view. */}
      <View style={[styles.mapArea, { bottom: sheetHeight ? sheetHeight + insets.bottom : 0 }]}>
        <PickerMap
          ref={mapRef}
          initial={start}
          zoom={PICK_ZOOM}
          satellite={satellite}
          user={here.status === 'granted' ? here.coords : null}
          landmarks={landmarks}
          dark={colors.isDark}
          accent={colors.primary}
          onMoveStart={onMoveStart}
          onMoveEnd={onMoveEnd}
          onReady={({ satellite: supported }) => setCanSatellite(supported)}
        />

        {/* The pin's tip is the exact centre of the map: the chosen point. */}
        <View pointerEvents="none" style={styles.pinLayer}>
          <Animated.View style={[styles.pinShadow, shadowStyle]} />
          <Animated.View style={[styles.pin, pinStyle]}>
            <Icon name="map-pin" size={44} color={isPickup ? colors.primary : green[900]} strokeWidth={2.2} />
          </Animated.View>
        </View>

        <View style={styles.mapButtons} pointerEvents="box-none">
          {canSatellite ? (
            <PressableScale
              onPress={() => setSatellite((on) => !on)}
              accessibilityRole="button"
              accessibilityLabel={satellite ? 'Show street map' : 'Show satellite view'}
              style={styles.typeButton}>
              <Icon name="layers" size={18} color={colors.primary} strokeWidth={2.4} />
              <Text style={styles.typeText}>{satellite ? 'Map' : 'Satellite'}</Text>
            </PressableScale>
          ) : null}
          <PressableScale
            onPress={() => void goToMe()}
            accessibilityRole="button"
            accessibilityLabel="Go to my location"
            style={styles.roundButton}>
            <Icon name="crosshair" size={20} color={colors.primary} strokeWidth={2.4} />
          </PressableScale>
        </View>
      </View>

      <SafeAreaView style={styles.chrome} edges={['top', 'bottom']} pointerEvents="box-none">
        <View style={styles.topBar}>
          <PressableScale
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={styles.roundButton}>
            <Icon name="chevron-left" size={24} color={colors.text} strokeWidth={2.4} />
          </PressableScale>
          <View style={styles.titlePill}>
            <Text style={styles.titleText}>
              {isPickup ? 'Set pickup point' : multiDrop ? `Set drop-off ${dropoffIndex + 1}` : 'Set drop-off point'}
            </Text>
          </View>
          <View style={styles.roundSpacer} />
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          onLayout={(event) => setSheetHeight(Math.round(event.nativeEvent.layout.height))}>
          <View style={styles.sheet}>
            <Text style={styles.hint}>
              {canSatellite && satellite
                ? 'Zoom in, find your roof or gate, and move the map to put the pin on it.'
                : 'Move the map to put the pin on the exact spot.'}
            </Text>

            <View style={styles.placeRow}>
              <View style={[styles.dot, { backgroundColor: isPickup ? colors.primary : colors.danger }]} />
              <View style={styles.placeText}>
                {busy ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator size="small" color={colors.primary} />
                    <Text style={styles.loadingText}>{lookup === 'moving' ? 'Finding this place…' : 'Getting the address…'}</Text>
                  </View>
                ) : (
                  <>
                    <TextInput
                      value={name}
                      onChangeText={(text) => {
                        setName(text);
                        setNameEdited(true);
                      }}
                      placeholder="Name this place, e.g. Blue gate opposite the mosque"
                      placeholderTextColor={colors.textDisabled}
                      maxLength={120}
                      accessibilityLabel="Place name"
                      style={styles.nameInput}
                    />
                    <Text style={styles.address} numberOfLines={2}>
                      {lookup === 'error' ? 'Could not get the address — the pin is still saved.' : pin?.address}
                    </Text>
                  </>
                )}
              </View>
            </View>

            <Button
              label={isPickup ? 'Confirm pickup' : 'Confirm drop-off'}
              onPress={confirm}
              disabled={busy || !pin || !name.trim()}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const useStyles = makeStyles(({ colors, type }) => ({
  container: { flex: 1, backgroundColor: colors.surfaceAlt },
  mapArea: { position: 'absolute', top: 0, left: 0, right: 0 },
  pinLayer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  // The pin layer covers the map, so its centre is the map's centre. The pin
  // icon is 44 px and its tip is ~40 px down: offset so the tip, not the
  // middle of the icon, marks the chosen point.
  pin: { position: 'absolute', left: '50%', top: '50%', marginLeft: -22, marginTop: -40 },
  pinShadow: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    marginLeft: -7,
    marginTop: -3,
    width: 14,
    height: 6,
    borderRadius: 7,
    backgroundColor: '#000',
  },
  chrome: { flex: 1, justifyContent: 'space-between' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.base,
    paddingTop: spacing.sm,
  },
  roundButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    ...shadows.sm,
  },
  roundSpacer: { width: 44 },
  mapButtons: {
    position: 'absolute',
    right: spacing.base,
    bottom: spacing.xl,
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  typeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    height: 40,
    paddingHorizontal: spacing.md,
    borderRadius: 20,
    backgroundColor: colors.surface,
    ...shadows.sm,
  },
  typeText: { ...type.label, color: colors.primary },
  titlePill: {
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    ...shadows.sm,
  },
  titleText: { ...type.label },
  sheet: {
    marginHorizontal: spacing.sm,
    marginBottom: spacing.sm,
    padding: spacing.base,
    gap: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    ...shadows.md,
  },
  hint: { ...type.caption },
  placeRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start', minHeight: 52 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 8 },
  placeText: { flex: 1, gap: 2 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingTop: 4 },
  loadingText: { ...type.bodySmall },
  nameInput: {
    ...type.subheading,
    paddingVertical: 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  address: { ...type.caption },
}));
