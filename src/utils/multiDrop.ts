import type { OrderDropoff } from '@/modules/orders/ordersTypes';

/** True for an order with several drop-offs (one pickup, 2-3 drop-offs). */
export function isMultiDrop(order: { dropoffs?: unknown[] | null } | null | undefined): boolean {
  return (order?.dropoffs?.length ?? 0) > 1;
}

/** The drop-offs still to deliver, in the customer's order. */
export function pendingDropoffs(order: { dropoffs?: OrderDropoff[] | null }): OrderDropoff[] {
  return (order.dropoffs ?? []).filter((d) => d.status !== 'DELIVERED');
}

/** "2 of 3 delivered" style counts. */
export function dropoffProgress(order: { dropoffs?: { status: string }[] | null }): {
  delivered: number;
  total: number;
} {
  const list = order.dropoffs ?? [];
  return { delivered: list.filter((d) => d.status === 'DELIVERED').length, total: list.length };
}
