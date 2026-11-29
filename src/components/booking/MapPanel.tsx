import { Camera, Map, Marker, UserLocation, type CameraStop } from '@maplibre/maplibre-react-native';
import { useMemo } from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { LandmarksLayer } from '@/components/booking/LandmarksLayer';
import { RouteLine } from '@/components/booking/RouteLine';
import { PressableScale, PulseDot } from '@/components/motion';
import { Icon } from '@/components/ui';
import { MINNA_CENTER } from '@/config/env';
import { useCurrentLocation } from '@/hooks/useCurrentLocation';
import { useGlidingPosition } from '@/hooks/useGlidingPosition';
import { trimRouteTo, useLineFeature, useRoadRoute, useRouteAnchor } from '@/hooks/useRoadRoute';
import { useLandmarks } from '@/modules/addresses/mapPlacesController';
import { green, makeStyles, radius, useTheme } from '@/theme';
import type { Place } from '@/types/models';

const STYLE_LIGHT = 'https://tiles.openfreemap.org/styles/liberty';
const STYLE_DARK = 'https://tiles.openfreemap.org/styles/dark';

const PADDING = { top: 60, right: 60, bottom: 60, left: 60 };

interface MapPanelProps {
  pickup?: Place | null;
  dropoff?: Place | null;
  style?: ViewStyle;
  showRoute?: boolean;
  driver?: { lat: number; lng: number; heading?: number } | null;
  driverTarget?: 'pickup' | 'dropoff';
  driverLabel?: string | null;
  /** Show the blue "you are here" dot, and open on the user when nothing is set. */
  showUserLocation?: boolean;
  /** Draw the landmarks people search for, so the map carries local names. */
  showLandmarks?: boolean;
  /** Adds a "Choose on map" button. */
  onPickOnMap?: () => void;
}

type LngLat = [number, number];

const toLngLat = (p: { lat: number; lng: number }): LngLat => [p.lng, p.lat];

/** Street level: names, buildings and landmarks are drawn from here in. */
const STREET_ZOOM = 15;

function cameraFor(points: LngLat[], here?: LngLat | null): CameraStop {
  if (points.length === 0) {
    return here
      ? { center: here, zoom: STREET_ZOOM, duration: 600, easing: 'ease' }
      : { center: [MINNA_CENTER.longitude, MINNA_CENTER.latitude], zoom: 13 };
  }
  const lngs = points.map((p) => p[0]);
  const lats = points.map((p) => p[1]);
  const west = Math.min(...lngs);
  const east = Math.max(...lngs);
  const south = Math.min(...lats);
  const north = Math.max(...lats);

  if (points.length === 1 || (east - west < 0.0005 && north - south < 0.0005)) {
    return { center: points[0], zoom: 15, duration: 600, easing: 'ease' };
  }
  return { bounds: [west, south, east, north], padding: PADDING, duration: 600, easing: 'ease' };
}

export function MapPanel({
  pickup,
  dropoff,
  style,
  showRoute = true,
  driver,
  driverTarget = 'pickup',
  driverLabel,
  showUserLocation = false,
  showLandmarks = false,
  onPickOnMap,
}: MapPanelProps) {
  const styles = useStyles();
  const { colors } = useTheme();

  const here = useCurrentLocation();
  const hereLngLat: LngLat | null = showUserLocation && here.coords ? toLngLat(here.coords) : null;
  const { data: landmarks } = useLandmarks(
    pickup ?? dropoff ?? here.coords ?? { lat: MINNA_CENTER.latitude, lng: MINNA_CENTER.longitude },
    showLandmarks,
  );

  const target = driverTarget === 'dropoff' ? dropoff : pickup;
  // Pings arrive every few seconds; glide between them so the rider moves.
  const { point: rider, heading } = useGlidingPosition(driver ?? null);

  // Real road routes (OpenStreetMap). The rider's route is re-fetched only
  // after they have moved a fair way, then trimmed to start at the bike.
  const tripRoute = useRoadRoute(showRoute ? pickup : null, showRoute ? dropoff : null);
  const riderAnchor = useRouteAnchor(driver ?? null);
  const approachRoute = useRoadRoute(riderAnchor, target);

  const approachCoords = useMemo(
    () => (approachRoute && rider ? trimRouteTo(approachRoute.coordinates, rider) : null),
    [approachRoute, rider],
  );
  // Once the rider is heading to the drop-off, their route is the trip itself.
  const headingToDropoff = Boolean(rider) && driverTarget === 'dropoff';
  const trip = useLineFeature(tripRoute && !headingToDropoff ? tripRoute.coordinates : null);
  const approach = useLineFeature(approachCoords);

  const stop = useMemo(
    () =>
      cameraFor(
        [
          ...[pickup, dropoff, driver].filter(Boolean).map((p) => toLngLat(p!)),
          ...(tripRoute?.coordinates ?? []),
          ...(approachRoute?.coordinates ?? []),
        ],
        hereLngLat,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      pickup?.lat,
      pickup?.lng,
      dropoff?.lat,
      dropoff?.lng,
      driver?.lat,
      driver?.lng,
      tripRoute,
      approachRoute,
      hereLngLat?.[0],
      hereLngLat?.[1],
    ],
  );

  return (
    <View style={[styles.container, style]}>
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={colors.isDark ? STYLE_DARK : STYLE_LIGHT}
        logo={false}
        attribution
        attributionPosition={{ bottom: 6, right: 6 }}
        compass={false}>
        <Camera {...stop} />

        {showLandmarks && landmarks ? (
          <LandmarksLayer landmarks={landmarks} color={colors.primary} dark={colors.isDark} />
        ) : null}

        {showUserLocation && here.status === 'granted' ? <UserLocation animated accuracy /> : null}

        {trip && tripRoute ? (
          <RouteLine
            id="trip"
            feature={trip}
            color={colors.primary}
            estimate={tripRoute.source === 'estimate'}
            // While the rider comes to pickup, their leg is the one that matters.
            faded={Boolean(approach)}
          />
        ) : null}

        {approach && approachRoute ? (
          <RouteLine
            id="approach"
            feature={approach}
            color={headingToDropoff ? colors.primary : green[900]}
            estimate={approachRoute.source === 'estimate'}
          />
        ) : null}

        {pickup ? (
          <Marker id="pickup" lngLat={toLngLat(pickup)} anchor="center">
            <View style={[styles.pin, styles.pinPickup]} />
          </Marker>
        ) : null}

        {dropoff ? (
          <Marker id="dropoff" lngLat={toLngLat(dropoff)} anchor="bottom">
            <View style={styles.dropoff}>
              <Icon name="map-pin" size={30} color={green[900]} strokeWidth={2.4} />
            </View>
          </Marker>
        ) : null}

        {rider ? (
          <Marker id="driver" lngLat={toLngLat(rider)} anchor={driverLabel ? 'bottom' : 'center'}>
            <View style={styles.driverPin}>
              {driverLabel ? (
                <View style={styles.label}>
                  <PulseDot color={colors.accent} size={7} />
                  <Text style={styles.labelText} numberOfLines={1}>
                    {driverLabel}
                  </Text>
                </View>
              ) : null}
              <View style={styles.driverWrap}>
                {heading != null ? (
                  <View style={[styles.headingWrap, { transform: [{ rotate: `${heading}deg` }] }]}>
                    <View style={styles.headingTip}>
                      <Icon name="navigation" size={12} color={green[900]} strokeWidth={2.6} />
                    </View>
                  </View>
                ) : null}
                <View style={styles.driver}>
                  <Icon name="bike" size={18} color="#FFFFFF" strokeWidth={2.4} />
                </View>
              </View>
            </View>
          </Marker>
        ) : null}
      </Map>

      {onPickOnMap ? (
        <PressableScale
          onPress={onPickOnMap}
          haptic="select"
          scaleTo={0.96}
          accessibilityRole="button"
          accessibilityLabel="Choose a place on the map"
          style={styles.pickChip}>
          <Icon name="map-pin" size={15} color={colors.primary} strokeWidth={2.4} />
          <Text style={styles.pickChipText}>Choose on map</Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  container: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceAlt,
  },
  pickChip: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  pickChipText: { fontSize: 13, fontWeight: '700', color: colors.text },
  pin: { width: 18, height: 18, borderRadius: 9, borderWidth: 4, backgroundColor: '#FFFFFF' },
  pinPickup: { borderColor: colors.primary },
  dropoff: { alignItems: 'center' },
  driverPin: { alignItems: 'center' },
  label: {
    maxWidth: 180,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: green[900],
    marginBottom: 4,
  },
  labelText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  driverWrap: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  headingWrap: { position: 'absolute', width: 52, height: 52, alignItems: 'center' },
  headingTip: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  driver: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
}));
