import type { DriverProfile } from '@/modules/drivers/driversTypes';
import type { FareBreakdown } from '@/modules/pricing/pricingTypes';
import type {
  OrderStatus,
  PaginationParams,
  PaymentMethod,
  PaymentStatus,
  TripRoute,
  VehicleType,
} from '@/modules/shared/apiTypes';

export interface ContactUser {
  id: string;
  name: string | null;
  phone: string | null;
}

export interface OrderDriver extends DriverProfile {
  user: ContactUser;
}

export interface Order extends TripRoute {
  id: string;
  /** Pickup code the customer reads aloud, e.g. "KMX-472". Null on older orders. */
  code?: string | null;
  userId: string;
  driverId: string | null;
  vehicleType: VehicleType;
  pickupPhone: string | null;
  dropoffPhone: string | null;
  distanceKm: number;
  durationMins: number;
  fare: number;
  currency: string;
  pricingSnapshot: FareBreakdown | null;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  platformFee: number;
  driverEarnings: number;
  /** Free ride: no platform commission; `fare` is already discounted. */
  commissionWaived?: boolean;
  /** Full price before the free-ride discount, shown crossed out. */
  originalFare?: number | null;
  cancellationReason: string | null;
  acceptedAt: string | null;
  reservedAt: string | null;
  arrivedAt: string | null;
  startedAt: string | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  searchRadiusKm: number | null;
  dispatchAttempts: number;
  /**
   * Set when the order was given to the rider instead of the rider claiming it.
   * Equal to `userId` when the customer chose them, otherwise an admin's id.
   */
  assignedById?: string | null;
  assignedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  user: ContactUser;
  driver: OrderDriver | null;
  /**
   * Multi-drop orders: every drop-off in delivery order (2-3). Empty or missing
   * for a single drop-off. On multi-drop orders dropoffLocation joins all the
   * stop names ("A → B → C") and dropoffLat/Lng is the last stop.
   */
  dropoffs?: OrderDropoff[];
}

export interface OrderEta {
  pickupMinutes: number | null;
  deliveryMinutes: number | null;
  driverHandlingOtherOrders: boolean;
}

export interface RideMessage {
  id: string;
  orderId: string;
  senderId: string;
  content: string;
  readAt: string | null;
  createdAt: string;
}

export interface RideRating {
  id: string;
  orderId: string;
  raterId: string;
  rateeId: string;
  score: number;
  comment: string | null;
  createdAt: string;
}

/** One stop of a multi-drop order (one pickup, 2-3 drop-offs). */
export interface OrderDropoff {
  id: string;
  sequence: number;
  location: string;
  lat: number;
  lng: number;
  phone: string | null;
  status: 'PENDING' | 'DELIVERED';
  deliveredAt: string | null;
}

export interface CreateOrderPayload extends TripRoute {
  vehicleType: VehicleType;
  paymentMethod: PaymentMethod;
  description?: string;
  pickupPhone?: string;
  dropoffPhone?: string;
  /** Multi-drop only: 2-3 drop-offs in delivery order. */
  dropoffs?: { location: string; lat: number; lng: number; phone?: string }[];
  dispatch?: boolean;
  /** Give the order to this previous rider instead of announcing it to everyone. */
  preferredDriverId?: string;
  rideRequestId?: string;
}

/** A rider this customer has used before who can take an order now. */
export interface PreviousRider {
  driverId: string;
  name: string | null;
  vehicleType: VehicleType;
  vehicleModel: string | null;
  vehicleColor: string | null;
  vehiclePlate: string | null;
  rating: number;
  distanceKm: number | null;
  tripsTogether: number;
  lastTripAt: string | null;
  held: number;
}

export interface ListOrdersParams extends PaginationParams {
  status?: OrderStatus;
  userId?: string;
  driverId?: string;
  vehicleType?: VehicleType;
}

export interface UpdateOrderStatusVariables {
  id: string;
  status: OrderStatus;
  reason?: string;
}

export interface CancelOrderVariables {
  id: string;
  reason?: string;
}

export interface UnreadCounts {
  counts: Record<string, number>;
  total: number;
}

export interface MarkReadResult {
  orderId: string;
  read: number;
  readAt: string;
}

export interface SendMessageVariables {
  id: string;
  content: string;
}

export interface RateOrderVariables {
  id: string;
  score: number;
  comment?: string;
}

export interface DriverLocation {
  driverId: string;
  lat: number;
  lng: number;
  heading: number | null;
  recordedAt: string | null;
  source: 'live' | 'last-known';
}

export interface TrackedOrder {
  orderId: string;
  code?: string | null;
  status: import('@/modules/shared/apiTypes').OrderStatus;
  description: string | null;
  vehicleType: string;
  fare: number;
  currency: string;
  pickup: { name: string; lat: number; lng: number };
  dropoff: { name: string; lat: number; lng: number };
  /** Multi-drop orders only; empty (or missing on older servers) for one drop-off. */
  dropoffs?: {
    id: string;
    sequence: number;
    name: string;
    lat: number;
    lng: number;
    status: 'PENDING' | 'DELIVERED';
    deliveredAt: string | null;
  }[];
  createdAt: string;
  driver: {
    driverId: string;
    name: string | null;
    phone: string | null;
    photoUrl: string | null;
    vehicleType: string;
    vehiclePlate: string | null;
    vehicleBrand: string | null;
    vehicleModel: string | null;
    rating: number;
    position: DriverLocation | null;
  } | null;
}
