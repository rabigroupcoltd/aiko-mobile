import { create } from 'zustand';

import type { VehicleType } from '@/modules/shared/apiTypes';
import type { Place } from '@/types/models';

export type SearchSource = 'idle' | 'cache' | 'remote';

export type MatchState = 'idle' | 'searching' | 'matched' | 'confirmed' | 'cancelled';

export const DEFAULT_VEHICLE_TYPE: VehicleType = 'TRICYCLE';

/** One pickup plus up to this many drop-offs in one booking. */
export const MAX_DROPOFFS = 3;

/** A drop-off after the first one (multi-drop bookings). */
export interface ExtraDropoff {
  place: Place | null;
  phone: string;
}

/** Every drop-off in delivery order: the first one, then the extra ones. */
export interface DropoffEntry {
  place: Place | null;
  phone: string;
}

export function allDropoffs(state: {
  dropoff: Place | null;
  dropoffPhone: string;
  extraDropoffs: ExtraDropoff[];
}): DropoffEntry[] {
  return [{ place: state.dropoff, phone: state.dropoffPhone }, ...state.extraDropoffs];
}

interface BookingState {
  pickup: Place | null;
  dropoff: Place | null;
  pickupPhone: string;
  dropoffPhone: string;
  /** Drop-offs 2 and 3 of a multi-drop booking (index 0 here is drop-off 2). */
  extraDropoffs: ExtraDropoff[];
  description: string;
  vehicleType: VehicleType;
  query: string;
  results: Place[];
  searchSource: SearchSource;
  searching: boolean;

  matchState: MatchState;
  requestId: string | null;
  orderId: string | null;

  setPickup: (p: Place | null) => void;
  setDropoff: (p: Place | null) => void;
  setDescription: (v: string) => void;
  setPickupPhone: (v: string) => void;
  setDropoffPhone: (v: string) => void;
  /** Adds an empty drop-off row (up to MAX_DROPOFFS in all). */
  addDropoff: () => void;
  /** `index` counts every drop-off: 0 is the first, 1 and 2 are the extra ones. */
  setDropoffAt: (index: number, place: Place | null) => void;
  setDropoffPhoneAt: (index: number, phone: string) => void;
  removeDropoffAt: (index: number) => void;
  setVehicleType: (v: VehicleType) => void;
  setQuery: (q: string) => void;
  setResults: (r: Place[], source: SearchSource) => void;
  setSearching: (v: boolean) => void;
  setMatchState: (s: MatchState) => void;
  setRequestId: (id: string | null) => void;
  confirmBooking: (orderId: string) => void;
  reset: () => void;
}

const initial = {
  pickup: null,
  dropoff: null,
  pickupPhone: '',
  dropoffPhone: '',
  extraDropoffs: [] as ExtraDropoff[],
  description: '',
  vehicleType: DEFAULT_VEHICLE_TYPE,
  query: '',
  results: [],
  searchSource: 'idle' as SearchSource,
  searching: false,
  matchState: 'idle' as MatchState,
  requestId: null,
  orderId: null,
};

export const useBookingStore = create<BookingState>()((set) => ({
  ...initial,

  setPickup: (pickup) => set({ pickup }),
  setDropoff: (dropoff) => set({ dropoff }),
  setDescription: (description) => set({ description }),
  setPickupPhone: (pickupPhone) => set({ pickupPhone }),
  setDropoffPhone: (dropoffPhone) => set({ dropoffPhone }),
  addDropoff: () =>
    set((state) =>
      state.extraDropoffs.length + 1 >= MAX_DROPOFFS
        ? state
        : { extraDropoffs: [...state.extraDropoffs, { place: null, phone: '' }] },
    ),
  setDropoffAt: (index, place) =>
    set((state) =>
      index === 0
        ? { dropoff: place }
        : {
            extraDropoffs: state.extraDropoffs.map((d, i) => (i === index - 1 ? { ...d, place } : d)),
          },
    ),
  setDropoffPhoneAt: (index, phone) =>
    set((state) =>
      index === 0
        ? { dropoffPhone: phone }
        : {
            extraDropoffs: state.extraDropoffs.map((d, i) => (i === index - 1 ? { ...d, phone } : d)),
          },
    ),
  removeDropoffAt: (index) =>
    set((state) => {
      if (index > 0) return { extraDropoffs: state.extraDropoffs.filter((_, i) => i !== index - 1) };
      // Removing the first: the next one moves up.
      const [next, ...rest] = state.extraDropoffs;
      if (!next) return { dropoff: null, dropoffPhone: '' };
      return { dropoff: next.place, dropoffPhone: next.phone, extraDropoffs: rest };
    }),
  setVehicleType: (vehicleType) => set({ vehicleType }),
  setQuery: (query) => set({ query }),
  setResults: (results, searchSource) => set({ results, searchSource }),
  setSearching: (searching) => set({ searching }),
  setMatchState: (matchState) => set({ matchState }),
  setRequestId: (requestId) => set({ requestId }),

  confirmBooking: (orderId) => set({ orderId, matchState: 'confirmed' }),

  reset: () => set((state) => ({ ...initial, vehicleType: state.vehicleType })),
}));
