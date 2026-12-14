/**
 * Money already collected, grouped by order.
 *
 * `orders.paid_total` is a server-maintained cache: a payment recorded on a
 * tablet only reaches that column after the sync round-trip. Summing the
 * payment rows the device already has gives the same answer immediately, so
 * the order list and the dashboard can settle an order offline.
 */
export function paidTotalsByOrder<T extends { amount: number; deleted_at?: string | null }>(
	payments: readonly T[],
	orderIdOf: (payment: T) => string
): Map<string, number> {
	const totals = new Map<string, number>();

	for (const payment of payments) {
		const orderId = orderIdOf(payment);
		// A revoked collection still marks the order as "known", at 0, so
		// callers do not fall back to the stale server cache.
		if (payment.deleted_at) {
			if (!totals.has(orderId)) totals.set(orderId, 0);
			continue;
		}
		totals.set(orderId, (totals.get(orderId) ?? 0) + payment.amount);
	}

	return totals;
}
