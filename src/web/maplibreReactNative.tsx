/**
 * Web stand-in for the slice of `@maplibre/maplibre-react-native` the app uses
 * (Map with region events, Camera with a ref, GeoJSONSource, Layer, Marker,
 * UserLocation), built on maplibre-gl — the same
 * engine, so styles, layers and paint props carry over unchanged.
 *
 * metro.config.js points the package at this file for web builds only; the
 * native app keeps the real library.
 */
import 'maplibre-gl/dist/maplibre-gl.css';

import maplibregl, { type LayerSpecification } from 'maplibre-gl';
import {
  createContext,
  forwardRef,
  useContext,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { View, type ViewStyle, type StyleProp } from 'react-native';

type LngLat = [number, number];

export interface CameraStop {
  center?: LngLat;
  zoom?: number;
  bounds?: [number, number, number, number];
  padding?: { top: number; right: number; bottom: number; left: number };
  duration?: number;
  easing?: string;
}

interface MapContextValue {
  map: maplibregl.Map | null;
  /** Bumped on every style load: sources and layers must be re-added after one. */
  styleVersion: number;
}

const MapContext = createContext<MapContextValue>({ map: null, styleVersion: 0 });
const SourceContext = createContext<string | null>(null);

/** Same shape as the native library's region events. */
export interface ViewStateChangeEvent {
  center: LngLat;
  zoom: number;
  bearing: number;
  pitch: number;
  bounds: [number, number, number, number];
  /** True when the user moved the map (drag, pinch), false for code-driven moves. */
  userInteraction: boolean;
  animated: boolean;
}

type RegionHandler = (event: { nativeEvent: ViewStateChangeEvent }) => void;

interface MapProps {
  style?: StyleProp<ViewStyle>;
  mapStyle: string;
  logo?: boolean;
  attribution?: boolean;
  attributionPosition?: Partial<Record<'top' | 'bottom' | 'left' | 'right', number>>;
  compass?: boolean;
  onRegionWillChange?: RegionHandler;
  onRegionDidChange?: RegionHandler;
  children?: ReactNode;
}

function viewState(map: maplibregl.Map, userInteraction: boolean): ViewStateChangeEvent {
  const c = map.getCenter();
  const b = map.getBounds();
  return {
    center: [c.lng, c.lat],
    zoom: map.getZoom(),
    bearing: map.getBearing(),
    pitch: map.getPitch(),
    bounds: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()],
    userInteraction,
    animated: !userInteraction,
  };
}

export function Map({
  style,
  mapStyle,
  attribution = true,
  attributionPosition,
  onRegionWillChange,
  onRegionDidChange,
  children,
}: MapProps) {
  const container = useRef<HTMLDivElement | null>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const [styleVersion, setStyleVersion] = useState(0);
  const initialStyle = useRef(mapStyle);
  const willChange = useRef(onRegionWillChange);
  const didChange = useRef(onRegionDidChange);
  willChange.current = onRegionWillChange;
  didChange.current = onRegionDidChange;

  useEffect(() => {
    if (!container.current) return;
    const instance = new maplibregl.Map({
      container: container.current,
      style: initialStyle.current,
      center: [6.5569, 9.6139],
      zoom: 12,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
    });
    instance.touchZoomRotate.disableRotation();
    if (attribution) {
      const corner = attributionPosition?.top !== undefined ? 'top-right' : 'bottom-right';
      instance.addControl(new maplibregl.AttributionControl({ compact: true }), corner);
      // MapLibre opens the compact credits expanded until the first drag, which
      // covers a third of a small map. Start collapsed; the (i) button opens it.
      const collapse = () =>
        container.current
          ?.querySelector('.maplibregl-ctrl-attrib')
          ?.classList.remove('maplibregl-compact-show');
      instance.once('load', collapse);
      instance.once('idle', collapse);
    }
    instance.on('style.load', () => setStyleVersion((v) => v + 1));
    // A move started by a finger carries the DOM event; code-driven moves don't.
    instance.on('movestart', (e) =>
      willChange.current?.({ nativeEvent: viewState(instance, Boolean(e.originalEvent)) }),
    );
    instance.on('moveend', (e) =>
      didChange.current?.({ nativeEvent: viewState(instance, Boolean(e.originalEvent)) }),
    );
    setMap(instance);

    // The container is sized by flexbox, which can settle after mount.
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(container.current);

    return () => {
      observer.disconnect();
      instance.remove();
      setMap(null);
    };
    // Created once; style changes are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (map && mapStyle !== initialStyle.current) {
      initialStyle.current = mapStyle;
      map.setStyle(mapStyle);
    }
  }, [map, mapStyle]);

  const value = useMemo(() => ({ map, styleVersion }), [map, styleVersion]);

  return (
    <View style={style}>
      <div ref={container} style={{ position: 'absolute', inset: 0 }} />
      <MapContext.Provider value={value}>{children}</MapContext.Provider>
    </View>
  );
}

/** The imperative camera API the app calls through a ref (subset of the native one). */
export interface CameraRef {
  easeTo: (options: CameraStop) => void;
  flyTo: (options: CameraStop) => void;
  jumpTo: (options: CameraStop) => void;
  zoomTo: (zoom: number, options?: { duration?: number }) => void;
  fitBounds: (
    bounds: [number, number, number, number],
    options?: { padding?: CameraStop['padding'] | number; duration?: number },
  ) => void;
}

type CameraProps = CameraStop & {
  /** Applied once when the map is created; later changes are ignored, like native. */
  initialViewState?: { center?: LngLat; zoom?: number; bounds?: [number, number, number, number] };
};

export const Camera = forwardRef<CameraRef, CameraProps>(function Camera(
  { center, zoom, bounds, padding, duration = 0, initialViewState },
  ref,
) {
  const { map } = useContext(MapContext);
  const key = JSON.stringify({ center, zoom, bounds, padding });

  useImperativeHandle(
    ref,
    () => {
      const move = (kind: 'easeTo' | 'flyTo' | 'jumpTo', o: CameraStop) => {
        if (!map) return;
        if (o.bounds) {
          map.fitBounds(
            [
              [o.bounds[0], o.bounds[1]],
              [o.bounds[2], o.bounds[3]],
            ],
            { padding: o.padding ?? 40, duration: kind === 'jumpTo' ? 0 : o.duration ?? 500, maxZoom: 16 },
          );
          return;
        }
        const target = { center: o.center, zoom: o.zoom ?? map.getZoom() };
        if (kind === 'jumpTo') map.jumpTo(target);
        else map[kind]({ ...target, duration: o.duration ?? 500, essential: true });
      };
      return {
        easeTo: (o) => move('easeTo', o),
        flyTo: (o) => move('flyTo', o),
        jumpTo: (o) => move('jumpTo', o),
        zoomTo: (z, o) => map?.easeTo({ zoom: z, duration: o?.duration ?? 500 }),
        fitBounds: (b, o) => move('easeTo', { bounds: b, padding: typeof o?.padding === 'number' ? undefined : o?.padding, duration: o?.duration }),
      };
    },
    [map],
  );

  // The opening view, once.
  const initialApplied = useRef(false);
  useEffect(() => {
    if (!map || !initialViewState || initialApplied.current) return;
    initialApplied.current = true;
    if (initialViewState.bounds) {
      const b = initialViewState.bounds;
      map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { duration: 0, padding: 40, maxZoom: 16 });
    } else if (initialViewState.center) {
      map.jumpTo({ center: initialViewState.center, zoom: initialViewState.zoom ?? map.getZoom() });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  useEffect(() => {
    if (!map) return;
    const options = { duration, essential: true };
    if (bounds) {
      map.fitBounds(
        [
          [bounds[0], bounds[1]],
          [bounds[2], bounds[3]],
        ],
        { ...options, padding: padding ?? 40, maxZoom: 16 },
      );
    } else if (center) {
      map.easeTo({ ...options, center, zoom: zoom ?? map.getZoom() });
    }
    // Re-run only when the requested view changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key]);

  return null;
});

/**
 * Runs once the map's style has loaded, and again after every style swap.
 * `style.load` is the signal; `map.isStyleLoaded()` is not usable here — it is
 * false while tiles are still downloading, and nothing re-renders when that
 * flips, so routes and landmarks were never added.
 */
function useStyleReady() {
  const { map, styleVersion } = useContext(MapContext);
  return map && styleVersion > 0 ? { map, styleVersion } : null;
}

export function GeoJSONSource({
  id,
  data,
  children,
}: {
  id: string;
  data: GeoJSON.GeoJSON;
  children?: ReactNode;
}) {
  const ready = useStyleReady();
  const [added, setAdded] = useState(false);

  useEffect(() => {
    if (!ready) return;
    const { map } = ready;
    if (!map.getSource(id)) map.addSource(id, { type: 'geojson', data });
    setAdded(true);
    return () => {
      setAdded(false);
      if (!map.getStyle()) return;
      map.getStyle().layers?.forEach((layer) => {
        if ('source' in layer && layer.source === id) map.removeLayer(layer.id);
      });
      if (map.getSource(id)) map.removeSource(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready?.map, ready?.styleVersion, id]);

  useEffect(() => {
    const source = ready?.map.getSource(id) as maplibregl.GeoJSONSource | undefined;
    source?.setData(data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  return added ? <SourceContext.Provider value={id}>{children}</SourceContext.Provider> : null;
}

export function Layer({
  id,
  type,
  layout,
  paint,
  minzoom,
  maxzoom,
  filter,
}: {
  id: string;
  type: 'line' | 'fill' | 'circle' | 'symbol';
  layout?: Record<string, unknown>;
  paint?: Record<string, unknown>;
  minzoom?: number;
  maxzoom?: number;
  filter?: unknown[];
}) {
  const ready = useStyleReady();
  const source = useContext(SourceContext);
  const spec = JSON.stringify({ type, layout, paint, minzoom, maxzoom, filter });

  useEffect(() => {
    if (!ready || !source) return;
    const { map } = ready;
    if (map.getLayer(id)) map.removeLayer(id);
    map.addLayer({
      id,
      type,
      source,
      layout: layout ?? {},
      paint: paint ?? {},
      ...(minzoom !== undefined ? { minzoom } : {}),
      ...(maxzoom !== undefined ? { maxzoom } : {}),
      ...(filter ? { filter } : {}),
    } as LayerSpecification);
    return () => {
      if (map.getStyle() && map.getLayer(id)) map.removeLayer(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready?.map, ready?.styleVersion, source, id, spec]);

  return null;
}

export function Marker({
  lngLat,
  anchor = 'center',
  onPress,
  children,
}: {
  id?: string;
  lngLat: LngLat;
  anchor?: maplibregl.PositionAnchor;
  onPress?: () => void;
  children?: ReactNode;
}) {
  const { map } = useContext(MapContext);
  const element = useMemo(() => document.createElement('div'), []);
  const marker = useRef<maplibregl.Marker | null>(null);
  const pressRef = useRef(onPress);
  pressRef.current = onPress;

  useEffect(() => {
    if (!map) return;
    const created = new maplibregl.Marker({ element, anchor }).setLngLat(lngLat).addTo(map);
    marker.current = created;
    const click = (event: MouseEvent) => {
      if (!pressRef.current) return;
      event.stopPropagation();
      pressRef.current();
    };
    element.addEventListener('click', click);
    return () => {
      element.removeEventListener('click', click);
      created.remove();
      marker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, element, anchor]);

  useEffect(() => {
    marker.current?.setLngLat(lngLat);
  }, [lngLat[0], lngLat[1]]);

  element.style.cursor = onPress ? 'pointer' : '';
  return createPortal(children, element);
}

const PULSE_STYLE_ID = 'aiko-user-location-style';

function ensurePulseStyle() {
  if (document.getElementById(PULSE_STYLE_ID)) return;
  const tag = document.createElement('style');
  tag.id = PULSE_STYLE_ID;
  tag.textContent =
    '@keyframes aikoUserPulse{0%{transform:scale(.6);opacity:.55}100%{transform:scale(2.4);opacity:0}}';
  document.head.appendChild(tag);
}

/** A circle of `metres` radius around a point, as a polygon (for the accuracy halo). */
function circlePolygon(lng: number, lat: number, metres: number): GeoJSON.Feature<GeoJSON.Polygon> {
  const steps = 48;
  const dLat = metres / 111_320;
  const dLng = metres / (111_320 * Math.cos((lat * Math.PI) / 180));
  const ring: LngLat[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * 2 * Math.PI;
    ring.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } };
}

/**
 * The blue "you are here" dot, from the browser's location. Like the native
 * component it never asks for permission itself: screens render it once the
 * app has permission (it watches quietly otherwise).
 */
export function UserLocation({
  animated = true,
  accuracy = false,
  visible = true,
}: {
  animated?: boolean;
  accuracy?: boolean;
  visible?: boolean;
  minDisplacement?: number;
}) {
  const [here, setHere] = useState<{ lng: number; lat: number; acc: number } | null>(null);

  useEffect(() => {
    if (!visible || !navigator.geolocation) return;
    if (animated) ensurePulseStyle();
    const watch = navigator.geolocation.watchPosition(
      (p) => setHere({ lng: p.coords.longitude, lat: p.coords.latitude, acc: p.coords.accuracy }),
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [visible, animated]);

  const halo = useMemo(
    () => (here && accuracy && here.acc > 15 ? circlePolygon(here.lng, here.lat, Math.min(here.acc, 500)) : null),
    [here, accuracy],
  );

  if (!visible || !here) return null;

  return (
    <>
      {halo ? (
        <GeoJSONSource id="aiko-user-accuracy" data={halo}>
          <Layer
            id="aiko-user-accuracy-fill"
            type="fill"
            paint={{ 'fill-color': '#2C6EBB', 'fill-opacity': 0.12, 'fill-outline-color': '#2C6EBB' }}
          />
        </GeoJSONSource>
      ) : null}
      <Marker lngLat={[here.lng, here.lat]} anchor="center">
        <div style={{ position: 'relative', width: 22, height: 22 }}>
          {animated ? (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: '50%',
                background: '#2C6EBB',
                animation: 'aikoUserPulse 2s ease-out infinite',
              }}
            />
          ) : null}
          <div
            style={{
              position: 'absolute',
              inset: 3,
              borderRadius: '50%',
              background: '#2C6EBB',
              border: '3px solid #FFFFFF',
              boxShadow: '0 1px 4px rgba(0,0,0,0.35)',
            }}
          />
        </div>
      </Marker>
    </>
  );
}
