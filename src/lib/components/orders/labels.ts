import type { OrderChannel, OrderStatus, PaymentMethod } from '#lib/domain/orders/order.js';

/**
 * Spanish presentation labels for the orders domain.
 *
 * Kept outside `domain/` on purpose: the domain speaks business, the UI speaks
 * Spanish. If the app is ever localised, only this file changes.
 */

export type BadgeVariant = 'neutral' | 'ok' | 'warn' | 'danger' | 'info';

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
	draft: 'Borrador',
	confirmed: 'Confirmado',
	in_production: 'En producción',
	ready: 'Listo',
	delivered: 'Entregado',
	cancelled: 'Cancelado'
};

export const ORDER_STATUS_VARIANT: Record<OrderStatus, BadgeVariant> = {
	draft: 'neutral',
	confirmed: 'info',
	in_production: 'warn',
	ready: 'ok',
	delivered: 'ok',
	cancelled: 'danger'
};

/** Verb shown on the button that performs a transition INTO that status. */
export const ORDER_STATUS_ACTION: Record<OrderStatus, string> = {
	draft: 'Guardar borrador',
	confirmed: 'Confirmar',
	in_production: 'Pasar a producción',
	ready: 'Marcar listo',
	delivered: 'Entregar',
	cancelled: 'Cancelar'
};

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
