/**
 * Money already collected, grouped by order.
 *
 * `orders.paid_total` is a server-maintained cache: a payment recorded on a
 * tablet only reaches that column after the sync round-trip. Summing the
 * payment rows the device already has gives the same answer immediately, so
 * the order list and the dashboard can settle an order offline.
 */
export function paidTotalsByOrder<T extends { amount: number }>(
	payments: readonly T[],
	orderIdOf: (payment: T) => string
): Map<string, number> {
	const totals = new Map<string, number>();

	for (const payment of payments) {
		const orderId = orderIdOf(payment);
		totals.set(orderId, (totals.get(orderId) ?? 0) + payment.amount);
	}

	return totals;
}
