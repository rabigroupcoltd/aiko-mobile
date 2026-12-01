import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native';
import { useMemo } from 'react';

import type { Landmark } from '@/modules/addresses/mapPlacesController';

/**
 * Places people in Minna actually search for — markets, schools, junctions —
 * drawn as small labelled dots. OpenStreetMap is thin in parts of town; these
 * fill the map with the names riders and customers use. Labels appear from
 * street level (zoom 13) and never cover each other.
 */
export function LandmarksLayer({
  landmarks,
  color,
  dark = false,
}: {
  landmarks: Landmark[];
  color: string;
  dark?: boolean;
}) {
  const data = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point>>(
    () => ({
      type: 'FeatureCollection',
      features: landmarks.map((l) => ({
        type: 'Feature',
        id: l.id,
        properties: { name: l.name },
        geometry: { type: 'Point', coordinates: [l.lng, l.lat] },
      })),
    }),
    [landmarks],
  );

  if (landmarks.length === 0) return null;

  return (
    <GeoJSONSource id="aiko-landmarks" data={data}>
      <Layer
        id="aiko-landmarks-dot"
        type="circle"
        minzoom={12}
        paint={{
          'circle-radius': 4,
          'circle-color': color,
          'circle-stroke-color': dark ? '#111917' : '#FFFFFF',
          'circle-stroke-width': 1.5,
        }}
      />
      <Layer
        id="aiko-landmarks-label"
        type="symbol"
        minzoom={13}
        layout={{
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'],
          'text-size': 11,
          'text-anchor': 'top',
          'text-offset': [0, 0.6],
          'text-max-width': 9,
          'text-optional': true,
        }}
        paint={
          dark
            ? { 'text-color': '#E6EDEA', 'text-halo-color': '#111917', 'text-halo-width': 1.4 }
            : { 'text-color': '#2F3B36', 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.4 }
        }
      />
    </GeoJSONSource>
  );
}
