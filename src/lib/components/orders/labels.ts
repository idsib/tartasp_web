import type { OrderChannel, PaymentMethod } from '#lib/domain/orders/order.js';

/**
 * Spanish presentation labels for the orders domain.
 *
 * Kept outside `domain/` on purpose: the domain speaks business, the UI speaks
 * Spanish. If the app is ever localised, only this file changes.
 */

export const CHANNEL_LABEL: Record<OrderChannel, string> = {
	phone: 'Teléfono',
	whatsapp: 'WhatsApp',
	web: 'Web',
	walk_in: 'En tienda',
	other: 'Otro'
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
	cash: 'Efectivo',
	card: 'Tarjeta',
	transfer: 'Transferencia',
	credit: 'Crédito'
};
