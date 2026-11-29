import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';

import AxiosWithToken from '@/constants/api_management/MyHttpHelperWithToken';
import type { ApiResponse } from '@/modules/shared/apiTypes';
import { metresBetween, type LatLng, type LngLat } from '@/utils/routeGeometry';

export { trimRouteTo } from '@/utils/routeGeometry';

/** Backend GET /routes — OpenStreetMap roads via OSRM. */
export interface RoadRoute {
  coordinates: LngLat[];
  distanceKm: number;
  durationMins: number;
  /** `estimate` = a straight line; routing was unavailable. Draw it as such. */
  source: 'osrm' | 'estimate';
}

/** ~11 m: small GPS wobble reuses the same route instead of fetching again. */
const fix = (n: number) => Math.round(n * 1e4) / 1e4;

/**
 * The road route between two points, for drawing on the map. Keeps showing
 * the previous line while a new one loads, so the map never flickers empty.
 */
export function useRoadRoute(from: LatLng | null | undefined, to: LatLng | null | undefined) {
  const key = from && to ? [fix(from.lat), fix(from.lng), fix(to.lat), fix(to.lng)] : null;

  const query = useQuery({
    queryKey: ['road-route', ...(key ?? [])],
    enabled: Boolean(key),
    queryFn: async () => {
      const [fromLat, fromLng, toLat, toLng] = key!;
      const { data } = await AxiosWithToken.get<ApiResponse<RoadRoute>>('/routes', {
        params: { fromLat, fromLng, toLat, toLng },
        timeout: 10_000,
      });
      return data.data;
    },
    // Roads don't change during a trip.
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    retry: 1,
    placeholderData: keepPreviousData,
  });

  return key ? query.data ?? null : null;
}

const REROUTE_AFTER_M = 150;
const REROUTE_EVERY_MS = 60_000;
const MIN_MOVE_FOR_TIMED_M = 30;

/**
 * Where to route a moving rider from. Changes only after they have moved
 * REROUTE_AFTER_M (or a minute has passed and they have moved a little), so a
 * position ping every few seconds doesn't mean a routing request each time.
 */
export function useRouteAnchor(
  position: LatLng | null | undefined,
  /** Change this (e.g. the selected order id) to start again from the current position. */
  resetKey?: string | null,
): LatLng | null {
  const [anchor, setAnchor] = useState<LatLng | null>(position ?? null);
  const setAt = useRef(Date.now());
  const lastKey = useRef(resetKey);

  useEffect(() => {
    if (!position) {
      setAnchor(null);
      return;
    }
    const keyChanged = lastKey.current !== resetKey;
    lastKey.current = resetKey;
    setAnchor((current) => {
      if (!current || keyChanged) {
        setAt.current = Date.now();
        return position;
      }
      const moved = metresBetween(current, position);
      const due = Date.now() - setAt.current > REROUTE_EVERY_MS && moved > MIN_MOVE_FOR_TIMED_M;
      if (moved > REROUTE_AFTER_M || due) {
        setAt.current = Date.now();
        return position;
      }
      return current;
    });
  }, [position?.lat, position?.lng, resetKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return anchor;
}

/** GeoJSON line for a MapLibre source. */
export function useLineFeature(coordinates: LngLat[] | null): GeoJSON.Feature<GeoJSON.LineString> | null {
  return useMemo(
    () =>
      coordinates && coordinates.length >= 2
        ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } }
        : null,
    [coordinates],
  );
}
