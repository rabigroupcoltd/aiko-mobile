/**
 * Web version of googlePlaces.ts. Browsers cannot call Google's Places web
 * service (no CORS), so the same two calls go through the backend, which
 * holds the API key. Same exports and shapes as the native file.
 */
import AxiosWithToken from '@/constants/api_management/MyHttpHelperWithToken';
import type { ApiResponse } from '@/modules/shared/apiTypes';

export const HAS_PLACES_KEY = true;

export interface PlacePrediction {
  placeId: string;
  mainText: string;
  secondaryText: string;
  description: string;
}

export interface ResolvedPlace {
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export function newSessionToken(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export async function autocomplete(
  query: string,
  sessionToken: string,
  bias?: { lat: number; lng: number },
): Promise<PlacePrediction[]> {
  if (!query.trim()) return [];
  const { data } = await AxiosWithToken.get<ApiResponse<PlacePrediction[]>>('/addresses/places/autocomplete', {
    timeout: 8000,
    params: { input: query, sessionToken, ...(bias ? { lat: bias.lat, lng: bias.lng } : {}) },
  });
  return data.data ?? [];
}

export async function getPlaceDetails(placeId: string, sessionToken: string): Promise<ResolvedPlace> {
  const { data } = await AxiosWithToken.get<ApiResponse<ResolvedPlace>>('/addresses/places/details', {
    timeout: 8000,
    params: { placeId, sessionToken },
  });
  if (!data.data) throw new Error('That place could not be found');
  return data.data;
}
