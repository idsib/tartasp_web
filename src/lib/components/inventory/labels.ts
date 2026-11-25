import type { Unit } from '#lib/core/units.js';
import type { StockMovementType } from '#lib/domain/inventory/stock.js';

/**
 * Spanish presentation labels for the inventory domain.
 *
 * The domain speaks business, the UI speaks Spanish: localising the app later
 * only touches this file.
 */

export type BadgeVariant = 'neutral' | 'ok' | 'warn' | 'danger' | 'info';

export const UNIT_LABEL: Record<Unit, string> = {
	g: 'g',
	kg: 'kg',
	ml: 'ml',
	l: 'l',
	unit: 'ud',
	dozen: 'docena'
};

export const MOVEMENT_TYPE_LABEL: Record<StockMovementType, string> = {
	purchase: 'Compra',
	adjustment: 'Ajuste',
	consumption: 'Consumo',
	waste: 'Merma',
	transfer_in: 'Traspaso entrada',
	transfer_out: 'Traspaso salida',
	return: 'Devolución',
	count: 'Recuento'
};

export const MOVEMENT_TYPE_VARIANT: Record<StockMovementType, BadgeVariant> = {
	purchase: 'ok',
	adjustment: 'info',
	consumption: 'neutral',
	waste: 'danger',
	transfer_in: 'info',
	transfer_out: 'info',
	return: 'warn',
	count: 'warn'
};

/**
 * "Entrada" / "Salida" reads better than "Ajuste" once the sign is known.
 * Purchases and consumption keep their own label.
 */
export function movementLabel(type: StockMovementType, quantity: number): string {
	if (type === 'adjustment') return quantity >= 0 ? 'Entrada' : 'Salida';
	return MOVEMENT_TYPE_LABEL[type];
}
