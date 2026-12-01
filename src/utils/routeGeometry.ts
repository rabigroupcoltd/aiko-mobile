export interface LatLng {
  lat: number;
  lng: number;
}

/** GeoJSON order. */
export type LngLat = [number, number];

/** Metres between two points (equirectangular — plenty for town distances). */
export function metresBetween(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.sqrt(x * x + y * y) * 6_371_000;
}

/**
 * The part of a route still ahead of `position`: drops what has already been
 * covered and starts the line exactly at `position`, so it always leaves from
 * the bike on the map.
 */
export function trimRouteTo(coordinates: LngLat[], position: LatLng | null | undefined): LngLat[] {
  if (!position || coordinates.length < 2) return coordinates;

  let nearest = 0;
  let best = Infinity;
  coordinates.forEach(([lng, lat], index) => {
    const d = metresBetween(position, { lat, lng });
    if (d < best) {
      best = d;
      nearest = index;
    }
  });

  const ahead = coordinates.slice(nearest + 1);
  // At (or past) the end: keep a final segment so there is still a line to draw.
  return ahead.length > 0
    ? [[position.lng, position.lat], ...ahead]
    : [[position.lng, position.lat], coordinates[coordinates.length - 1]];
}
