/**
 * Web stand-in for the slice of `@maplibre/maplibre-react-native` the app uses
 * (Map, Camera, GeoJSONSource, Layer, Marker), built on maplibre-gl — the same
 * engine, so styles, layers and paint props carry over unchanged.
 *
 * metro.config.js points the package at this file for web builds only; the
 * native app keeps the real library.
 */
import 'maplibre-gl/dist/maplibre-gl.css';

import maplibregl, { type LayerSpecification } from 'maplibre-gl';
import {
  createContext,
  useContext,
  useEffect,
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

interface MapProps {
  style?: StyleProp<ViewStyle>;
  mapStyle: string;
  logo?: boolean;
  attribution?: boolean;
  attributionPosition?: Partial<Record<'top' | 'bottom' | 'left' | 'right', number>>;
  compass?: boolean;
  children?: ReactNode;
}

export function Map({ style, mapStyle, attribution = true, attributionPosition, children }: MapProps) {
  const container = useRef<HTMLDivElement | null>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const [styleVersion, setStyleVersion] = useState(0);
  const initialStyle = useRef(mapStyle);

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
    }
    instance.on('style.load', () => setStyleVersion((v) => v + 1));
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

export function Camera({ center, zoom, bounds, padding, duration = 0 }: CameraStop) {
  const { map } = useContext(MapContext);
  const key = JSON.stringify({ center, zoom, bounds, padding });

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
}

/** Runs once the map's style has loaded, and again after every style swap. */
function useStyleReady() {
  const { map, styleVersion } = useContext(MapContext);
  return map && styleVersion > 0 && map.isStyleLoaded() !== false ? { map, styleVersion } : null;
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
}: {
  id: string;
  type: 'line' | 'fill' | 'circle' | 'symbol';
  layout?: Record<string, unknown>;
  paint?: Record<string, unknown>;
}) {
  const ready = useStyleReady();
  const source = useContext(SourceContext);
  const spec = JSON.stringify({ type, layout, paint });

  useEffect(() => {
    if (!ready || !source) return;
    const { map } = ready;
    if (map.getLayer(id)) map.removeLayer(id);
    map.addLayer({ id, type, source, layout: layout ?? {}, paint: paint ?? {} } as LayerSpecification);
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
