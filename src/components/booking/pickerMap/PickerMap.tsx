import Constants from 'expo-constants';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE, type Details, type Region } from 'react-native-maps';

import { PickerMapLibre } from './PickerMapLibre';
import { MAX_ZOOM, sameSpot, type PickerMapHandle, type PickerMapProps } from './types';

/**
 * Set in app.config.ts when the build has a Google Maps key for this platform.
 * Without a key the Google SDK shows a blank map (Android) or crashes (iOS),
 * so those builds keep the free street map instead.
 */
const HAS_GOOGLE_MAPS = Boolean(
  (Constants.expoConfig?.extra?.googleMaps as Record<string, boolean> | undefined)?.[Platform.OS],
);

/** Aiko's own landmark names drawn over the map: Minna names people actually use. */
const MAX_LANDMARKS = 60;

/** "Choose on map": Google satellite photos so people can find their own roof. */
export const PickerMap = forwardRef<PickerMapHandle, PickerMapProps>(function PickerMap(props, ref) {
  return HAS_GOOGLE_MAPS ? <GooglePickerMap {...props} ref={ref} /> : <PickerMapLibre {...props} ref={ref} />;
});

const GooglePickerMap = forwardRef<PickerMapHandle, PickerMapProps>(function GooglePickerMap(
  { initial, zoom, satellite, user, landmarks, accent, onMoveStart, onMoveEnd, onReady },
  ref,
) {
  const mapRef = useRef<MapView>(null);
  const last = useRef(initial);
  const dragging = useRef(false);

  useImperativeHandle(ref, () => ({
    flyTo(lat, lng, z = zoom) {
      last.current = { lat, lng };
      mapRef.current?.animateCamera({ center: { latitude: lat, longitude: lng }, zoom: z }, { duration: 600 });
    },
  }), [zoom]);

  useEffect(() => {
    onReady?.({ satellite: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onRegionChange = useCallback(
    (_region: Region, details: Details) => {
      if (!details?.isGesture || dragging.current) return;
      dragging.current = true;
      onMoveStart();
    },
    [onMoveStart],
  );

  const onRegionChangeComplete = useCallback(
    (region: Region) => {
      dragging.current = false;
      const next = { lat: region.latitude, lng: region.longitude };
      if (sameSpot(next, last.current)) return;
      last.current = next;
      onMoveEnd(next);
    },
    [onMoveEnd],
  );

  // Custom marker views are snapshotted: let them draw once, then freeze them
  // so dragging the map stays smooth.
  const [trackLabels, setTrackLabels] = useState(true);
  useEffect(() => {
    setTrackLabels(true);
    const timer = setTimeout(() => setTrackLabels(false), 500);
    return () => clearTimeout(timer);
  }, [landmarks]);

  return (
    <MapView
      ref={mapRef}
      provider={PROVIDER_GOOGLE}
      style={StyleSheet.absoluteFill}
      initialCamera={{
        center: { latitude: initial.lat, longitude: initial.lng },
        zoom,
        heading: 0,
        pitch: 0,
      }}
      mapType={satellite ? 'hybrid' : 'standard'}
      maxZoomLevel={MAX_ZOOM}
      showsUserLocation={Boolean(user)}
      showsMyLocationButton={false}
      showsCompass={false}
      toolbarEnabled={false}
      pitchEnabled={false}
      rotateEnabled={false}
      moveOnMarkerPress={false}
      onRegionChange={onRegionChange}
      onRegionChangeComplete={onRegionChangeComplete}>
      {landmarks?.slice(0, MAX_LANDMARKS).map((l) => (
        <Marker
          key={l.id}
          coordinate={{ latitude: l.lat, longitude: l.lng }}
          anchor={{ x: 0.5, y: 0.15 }}
          tracksViewChanges={trackLabels}
          tappable={false}>
          <View style={styles.landmark}>
            <View style={[styles.landmarkDot, { backgroundColor: accent }]} />
            <Text style={[styles.landmarkText, !satellite && styles.landmarkTextOnStreets]} numberOfLines={2}>
              {l.name}
            </Text>
          </View>
        </Marker>
      ))}
    </MapView>
  );
});

const styles = StyleSheet.create({
  landmark: { alignItems: 'center', maxWidth: 120 },
  landmarkDot: { width: 9, height: 9, borderRadius: 5, borderWidth: 1.5, borderColor: '#FFFFFF' },
  landmarkText: {
    marginTop: 2,
    fontSize: 11,
    fontWeight: '600',
    color: '#FFFFFF',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  landmarkTextOnStreets: { color: '#2F3B36', textShadowColor: 'rgba(255,255,255,0.95)' },
});
