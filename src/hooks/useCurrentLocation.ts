import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';

import { createLogger } from '@/utils/logger';

const log = createLogger('location:here');

export interface Coords {
  lat: number;
  lng: number;
}

export type LocationStatus = 'unknown' | 'granted' | 'denied';

// Shared across screens, so the map opens where the user is without waiting.
let lastKnown: Coords | null = null;

/**
 * Where the user is right now, for centring maps and "use my location".
 * Foreground only, and never prompts on its own unless `prompt` is set — the
 * `locate()` it returns asks for permission when called from a tap.
 */
export function useCurrentLocation({ prompt = false }: { prompt?: boolean } = {}) {
  const [coords, setCoords] = useState<Coords | null>(lastKnown);
  const [status, setStatus] = useState<LocationStatus>('unknown');

  const resolve = useCallback(async (ask: boolean): Promise<Coords | null> => {
    try {
      let permission = await Location.getForegroundPermissionsAsync();
      if (!permission.granted && ask && permission.canAskAgain) {
        permission = await Location.requestForegroundPermissionsAsync();
      }
      if (!permission.granted) {
        setStatus('denied');
        return null;
      }
      setStatus('granted');

      // A recent fix shows the map at once; a fresh one follows.
      const recent = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000 });
      if (recent) {
        lastKnown = { lat: recent.coords.latitude, lng: recent.coords.longitude };
        setCoords(lastKnown);
      }
      const fresh = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      lastKnown = { lat: fresh.coords.latitude, lng: fresh.coords.longitude };
      setCoords(lastKnown);
      return lastKnown;
    } catch (error) {
      log.warn('could not get the current location', error);
      return lastKnown;
    }
  }, []);

  useEffect(() => {
    void resolve(prompt);
    // Once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { coords, status, locate: () => resolve(true) };
}
