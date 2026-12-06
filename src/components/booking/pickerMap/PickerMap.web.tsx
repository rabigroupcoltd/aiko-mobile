/* eslint-disable @typescript-eslint/no-explicit-any -- the Google Maps JS API is loaded at runtime, untyped */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Landmark } from '@/modules/addresses/mapPlacesController';
import { createLogger } from '@/utils/logger';

import { PickerMapLibre } from './PickerMapLibre';
import { MAX_ZOOM, sameSpot, type LatLng, type PickerMapHandle, type PickerMapProps } from './types';

const log = createLogger('pickerMap');

/**
 * Browser key for the Maps JavaScript API. It is public by design: restrict it
 * in Google Cloud to the app's website and to the Maps JavaScript API only.
 */
const WEB_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY ?? '';
const MAX_LANDMARKS = 60;

type GoogleMaps = any;

let loader: Promise<GoogleMaps> | null = null;
let authFailed = false;
const authFailureListeners = new Set<() => void>();

/** Load the Maps JavaScript API once per page. */
function loadGoogleMaps(): Promise<GoogleMaps> {
  const w = window as any;
  if (w.google?.maps?.Map) return Promise.resolve(w.google.maps);
  if (loader) return loader;

  loader = new Promise<GoogleMaps>((resolve, reject) => {
    // Google calls this global when the key is wrong or not allowed on this site.
    w.gm_authFailure = () => {
      authFailed = true;
      authFailureListeners.forEach((fn) => fn());
    };
    const callback = '__aikoGoogleMapsReady';
    w[callback] = () => {
      delete w[callback];
      w.google.maps
        .importLibrary('maps')
        .then(() => resolve(w.google.maps))
        .catch(reject);
    };
    const script = document.createElement('script');
    script.src =
      'https://maps.googleapis.com/maps/api/js' +
      `?key=${encodeURIComponent(WEB_KEY)}&v=weekly&loading=async&region=NG&callback=${callback}`;
    script.async = true;
    script.onerror = () => {
      script.remove();
      loader = null;
      reject(new Error('Google Maps did not load'));
    };
    document.head.appendChild(script);
  });
  return loader;
}

/** "Choose on map": Google satellite photos so people can find their own roof. */
export const PickerMap = forwardRef<PickerMapHandle, PickerMapProps>(function PickerMap(props, ref) {
  const [failed, setFailed] = useState(!WEB_KEY || authFailed);
  return failed ? (
    <PickerMapLibre {...props} ref={ref} />
  ) : (
    <GooglePickerMap {...props} ref={ref} onFail={() => setFailed(true)} />
  );
});

const GooglePickerMap = forwardRef<PickerMapHandle, PickerMapProps & { onFail(): void }>(function GooglePickerMap(
  { initial, zoom, satellite, user, landmarks, accent, onMoveStart, onMoveEnd, onReady, onFail },
  ref,
) {
  const hostRef = useRef<View>(null);
  const [map, setMap] = useState<any>(null);
  const last = useRef<LatLng>(initial);

  // Latest callbacks, so the map's listeners never go stale.
  const handlers = useRef({ onMoveStart, onMoveEnd, onReady, onFail });
  handlers.current = { onMoveStart, onMoveEnd, onReady, onFail };

  useEffect(() => {
    let cancelled = false;
    let listeners: any[] = [];
    const onAuthFailure = () => handlers.current.onFail();
    authFailureListeners.add(onAuthFailure);

    loadGoogleMaps()
      .then((maps) => {
        if (cancelled) return;
        const element = hostRef.current as unknown as HTMLElement;
        const created = new maps.Map(element, {
          center: initial,
          zoom,
          maxZoom: MAX_ZOOM,
          mapTypeId: satellite ? 'hybrid' : 'roadmap',
          tilt: 0,
          disableDefaultUI: true,
          // One finger drags the map: there is no page to scroll behind it.
          gestureHandling: 'greedy',
          clickableIcons: false,
          keyboardShortcuts: false,
        });
        listeners = [
          created.addListener('dragstart', () => handlers.current.onMoveStart()),
          created.addListener('idle', () => {
            const c = created.getCenter();
            if (!c) return;
            const next = { lat: c.lat(), lng: c.lng() };
            if (sameSpot(next, last.current)) return;
            last.current = next;
            handlers.current.onMoveEnd(next);
          }),
        ];
        setMap(created);
        handlers.current.onReady?.({ satellite: true });
      })
      .catch((error) => {
        log.warn('Google Maps failed, using the street map', error);
        if (!cancelled) handlers.current.onFail();
      });

    return () => {
      cancelled = true;
      authFailureListeners.delete(onAuthFailure);
      listeners.forEach((l) => l.remove());
    };
    // Created once; later prop changes are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    map?.setMapTypeId(satellite ? 'hybrid' : 'roadmap');
  }, [map, satellite]);

  useImperativeHandle(ref, () => ({
    flyTo(lat, lng, z = zoom) {
      last.current = { lat, lng };
      if (!map) return;
      map.setZoom(z);
      map.panTo({ lat, lng });
    },
  }), [map, zoom]);

  useDomMarkers(map, user, landmarks, accent, satellite);

  return <View ref={hostRef} style={StyleSheet.absoluteFill} />;
});

/**
 * The blue "you are here" dot and Aiko's landmark names, drawn as plain DOM
 * elements over the map (the classic Marker is deprecated, and Advanced Markers
 * need a Map ID).
 */
function useDomMarkers(
  map: any,
  user: LatLng | null,
  landmarks: Landmark[] | undefined,
  accent: string,
  satellite: boolean,
) {
  useEffect(() => {
    if (!map) return;
    const maps = (window as any).google.maps;

    class DomMarker extends maps.OverlayView {
      position: LatLng;
      element: HTMLElement;

      constructor(position: LatLng, element: HTMLElement) {
        super();
        this.position = position;
        this.element = element;
        this.setMap(map);
      }
      onAdd() {
        this.getPanes().overlayLayer.appendChild(this.element);
      }
      draw() {
        const point = this.getProjection().fromLatLngToDivPixel(new maps.LatLng(this.position));
        if (!point) return;
        this.element.style.left = `${point.x}px`;
        this.element.style.top = `${point.y}px`;
      }
      onRemove() {
        this.element.remove();
      }
    }

    const overlays: any[] = [];

    for (const l of landmarks?.slice(0, MAX_LANDMARKS) ?? []) {
      const el = document.createElement('div');
      el.style.cssText =
        'position:absolute;transform:translate(-50%,-5px);display:flex;flex-direction:column;align-items:center;' +
        'max-width:120px;pointer-events:none;font:600 11px/1.25 system-ui,sans-serif;text-align:center;';
      const dot = document.createElement('div');
      dot.style.cssText = `width:9px;height:9px;border-radius:50%;border:1.5px solid #fff;box-sizing:border-box;background:${accent}`;
      const label = document.createElement('div');
      label.textContent = l.name;
      label.style.cssText = satellite
        ? 'margin-top:2px;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.9)'
        : 'margin-top:2px;color:#2F3B36;text-shadow:0 0 3px #fff,0 0 3px #fff';
      el.append(dot, label);
      overlays.push(new DomMarker({ lat: l.lat, lng: l.lng }, el));
    }

    if (user) {
      const el = document.createElement('div');
      el.style.cssText =
        'position:absolute;transform:translate(-50%,-50%);width:16px;height:16px;border-radius:50%;' +
        'background:#1A73E8;border:3px solid #fff;box-sizing:border-box;box-shadow:0 0 0 6px rgba(26,115,232,.25);pointer-events:none;';
      overlays.push(new DomMarker(user, el));
    }

    return () => overlays.forEach((o) => o.setMap(null));
  }, [map, user?.lat, user?.lng, landmarks, accent, satellite]); // eslint-disable-line react-hooks/exhaustive-deps
}
