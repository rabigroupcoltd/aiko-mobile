import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native';

/**
 * A route on the map. Real roads get a white casing underneath so the line
 * reads on any map style; a straight-line fallback (routing unavailable) is
 * drawn dashed and lighter so it never passes for a road.
 */
export function RouteLine({
  id,
  feature,
  color,
  estimate,
  faded,
}: {
  id: string;
  feature: GeoJSON.Feature<GeoJSON.LineString>;
  color: string;
  estimate: boolean;
  /** De-emphasised, e.g. the trip while the rider is still coming to pickup. */
  faded?: boolean;
}) {
  const opacity = faded ? 0.45 : 1;
  return (
    <GeoJSONSource id={id} data={feature}>
      {estimate ? null : (
        <Layer
          id={`${id}-casing`}
          type="line"
          layout={{ 'line-cap': 'round', 'line-join': 'round' }}
          paint={{ 'line-color': '#FFFFFF', 'line-width': 8, 'line-opacity': 0.9 * opacity }}
        />
      )}
      <Layer
        id={`${id}-line`}
        type="line"
        layout={{ 'line-cap': 'round', 'line-join': 'round' }}
        paint={
          estimate
            ? { 'line-color': color, 'line-width': 3, 'line-opacity': 0.6 * opacity, 'line-dasharray': [1.5, 1.5] }
            : { 'line-color': color, 'line-width': 5, 'line-opacity': opacity }
        }
      />
    </GeoJSONSource>
  );
}
