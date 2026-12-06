import {
  Camera,
  Map,
  UserLocation,
  type CameraRef,
  type ViewStateChangeEvent,
} from '@maplibre/maplibre-react-native';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import { StyleSheet, type NativeSyntheticEvent } from 'react-native';

import { LandmarksLayer } from '@/components/booking/LandmarksLayer';

import { sameSpot, type PickerMapHandle, type PickerMapProps } from './types';

const STYLE_LIGHT = 'https://tiles.openfreemap.org/styles/liberty';
const STYLE_DARK = 'https://tiles.openfreemap.org/styles/dark';

/**
 * Street map without satellite photos (OpenFreeMap). Used only when no Google
 * Maps key is set for this build, so the picker never ends up blank.
 */
export const PickerMapLibre = forwardRef<PickerMapHandle, PickerMapProps>(function PickerMapLibre(
  { initial, zoom, user, landmarks, dark, accent, onMoveStart, onMoveEnd, onReady },
  ref,
) {
  const cameraRef = useRef<CameraRef>(null);
  const last = useRef(initial);

  useImperativeHandle(ref, () => ({
    flyTo(lat, lng, z = zoom) {
      last.current = { lat, lng };
      cameraRef.current?.easeTo({ center: [lng, lat], zoom: z, duration: 600 });
    },
  }), [zoom]);

  useEffect(() => {
    onReady?.({ satellite: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onWillChange = useCallback(
    (event: NativeSyntheticEvent<ViewStateChangeEvent>) => {
      if (event.nativeEvent.userInteraction) onMoveStart();
    },
    [onMoveStart],
  );

  const onDidChange = useCallback(
    (event: NativeSyntheticEvent<ViewStateChangeEvent>) => {
      const [lng, lat] = event.nativeEvent.center;
      const next = { lat, lng };
      if (sameSpot(next, last.current)) return;
      last.current = next;
      onMoveEnd(next);
    },
    [onMoveEnd],
  );

  return (
    <Map
      style={StyleSheet.absoluteFill}
      mapStyle={dark ? STYLE_DARK : STYLE_LIGHT}
      logo={false}
      attribution
      attributionPosition={{ top: 70, right: 8 }}
      compass={false}
      onRegionWillChange={onWillChange}
      onRegionDidChange={onDidChange}>
      <Camera ref={cameraRef} initialViewState={{ center: [initial.lng, initial.lat], zoom }} />
      {landmarks ? <LandmarksLayer landmarks={landmarks} color={accent} dark={dark} /> : null}
      {user ? <UserLocation animated accuracy /> : null}
    </Map>
  );
});
