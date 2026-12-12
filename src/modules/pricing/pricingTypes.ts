import type { VehicleType } from '@/modules/shared/apiTypes';

export interface PricingRule {
  id: string;
  vehicleType: VehicleType;
  baseFare: number;
  perKm: number;
  perMinute: number;
  minimumFare: number;
  bookingFee: number;
  surgeMultiplier: number;
  avgSpeedKph: number;
  platformFeePercent: number;
  currency: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FareBreakdown {
  baseFare: number;
  distanceCharge: number;
  timeCharge: number;
  bookingFee: number;
  surgeMultiplier: number;
  minimumFareApplied: boolean;
  fareOverridden?: boolean;
}

export interface FareQuote {
  vehicleType: VehicleType;
  currency: string;
  distanceKm: number;
  durationMins: number;
  /** What the customer pays — already discounted on a free ride. */
  fare: number;
  platformFee: number;
  driverEarnings: number;
  /** Free ride: no platform commission on this trip. Optional for older servers. */
  commissionWaived?: boolean;
  /** Full price before the free-ride discount, shown crossed out. */
  originalFare?: number | null;
  /** Free rides this customer still has, counting this one. Null when the promo has no per-customer limit. */
  freeRidesLeft?: number | null;
  breakdown: FareBreakdown;
}

export interface FareEstimatePayload {
  vehicleType: VehicleType;
  pickupLat: number;
  pickupLng: number;
  dropoffLat: number;
  dropoffLng: number;
  /** Multi-drop only: every drop-off in delivery order (2-3). dropoffLat/Lng = the last one. */
  dropoffs?: { lat: number; lng: number }[];
}

export type FareEstimateAllPayload = FareEstimatePayload;

export interface UpsertPricingRulePayload {
  baseFare: number;
  perKm: number;
  perMinute: number;
  minimumFare: number;
  bookingFee?: number;
  surgeMultiplier?: number;
  avgSpeedKph?: number;
  platformFeePercent?: number;
  currency?: string;
  isActive?: boolean;
}

export interface UpsertPricingRuleVariables extends UpsertPricingRulePayload {
  vehicleType: VehicleType;
}

export type UpdatePricingRulePayload = Partial<UpsertPricingRulePayload>;

export interface UpdatePricingRuleVariables extends UpdatePricingRulePayload {
  vehicleType: VehicleType;
}
