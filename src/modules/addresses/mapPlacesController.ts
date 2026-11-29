import { useQuery } from '@tanstack/react-query';

import AxiosWithToken from '@/constants/api_management/MyHttpHelperWithToken';
import type { ApiResponse } from '@/modules/shared/apiTypes';
import type { Place } from '@/types/models';

/** GET /addresses/places/reverse — what a map pin resolves to. */
export interface ReversePlace {
  name: string;
  address: string;
  lat: number;
  lng: number;
  placeId: string | null;
  source: 'landmark' | 'google' | 'osm' | 'coordinates';
}

export interface Landmark {
  id: string;
  name: string;
  lat: number;
  lng: number;
  category: string | null;
}

export async function reverseGeocode(lat: number, lng: number): Promise<ReversePlace> {
  const { data } = await AxiosWithToken.get<ApiResponse<ReversePlace>>('/addresses/places/reverse', {
    params: { lat, lng },
    timeout: 10_000,
  });
  return data.data;
}

/** A booking Place from a resolved pin. The pin's exact position is kept. */
export function placeFromPin(pin: ReversePlace, name?: string): Place {
  const label = name?.trim() || pin.name;
  return {
    id: `pin:${pin.lat.toFixed(6)},${pin.lng.toFixed(6)}`,
    name: label,
    address: pin.address,
    lat: pin.lat,
    lng: pin.lng,
    placeId: pin.placeId,
    category: null,
    source: 'REMOTE',
    isDefault: false,
  };
}

/**
 * The places people search for most around a point, drawn on the map. The
 * key is rounded to ~1 km so panning a little doesn't refetch.
 */
export function useLandmarks(center: { lat: number; lng: number } | null, enabled = true) {
  const lat = center ? Math.round(center.lat * 100) / 100 : null;
  const lng = center ? Math.round(center.lng * 100) / 100 : null;

  return useQuery({
    queryKey: ['landmarks', lat, lng],
    enabled: enabled && lat != null && lng != null,
    queryFn: async () => {
      const { data } = await AxiosWithToken.get<ApiResponse<Landmark[]>>('/addresses/places/landmarks', {
        params: { lat, lng, radiusKm: 6 },
      });
      return data.data ?? [];
    },
    staleTime: 30 * 60_000,
    gcTime: 60 * 60_000,
    retry: 1,
  });
}
