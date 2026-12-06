import type { Landmark } from '@/modules/addresses/mapPlacesController';

export interface LatLng {
  lat: number;
  lng: number;
}

/** What the "Choose on map" screen can ask of the map. */
export interface PickerMapHandle {
  /** Move the camera; the move does not count as the user dragging. */
  flyTo(lat: number, lng: number, zoom?: number): void;
}

export interface PickerMapProps {
  /** Where the map opens. Later changes are ignored: use flyTo. */
  initial: LatLng;
  zoom: number;
  /** Satellite photos with street names on top (only where `satellite` is supported). */
  satellite: boolean;
  /** The user's position, drawn as a blue dot. */
  user: LatLng | null;
  landmarks?: Landmark[];
  dark?: boolean;
  accent: string;
  /** The user started dragging the map. */
  onMoveStart(): void;
  /** The map came to rest at a new centre (after a drag, pinch or flyTo). */
  onMoveEnd(center: LatLng): void;
  /** Tells the screen whether the satellite toggle can be offered. */
  onReady?(info: { satellite: boolean }): void;
}

/** Close enough to count as "the map did not move" (about 1 m). */
export function sameSpot(a: LatLng, b: LatLng): boolean {
  return Math.abs(a.lat - b.lat) < 1e-5 && Math.abs(a.lng - b.lng) < 1e-5;
}

/** Close enough to see rooftops. */
export const MAX_ZOOM = 21;
