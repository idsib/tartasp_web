import { describe, expect, it } from 'vitest';
import {
	buildCalendarEvents,
	groupEventsByDate,
	monthGridDays,
	parseSlotHourRange,
	shiftAnchor,
	weekDays
} from '#lib/domain/calendar/calendar.js';

const REFERENCE = '2026-11-25'; // Wednesday

describe('calendar grid and navigation math', () => {
	it('builds a Monday-first month grid with 35 or 42 cells', () => {
		const nov2026 = monthGridDays('2026-11-25');
		// Nov 1 2026 is Sunday (weekdayIndex = 6), 30 days -> 6 + 30 = 36 -> 42 cells
		expect(nov2026).toHaveLength(42);
		expect(nov2026[0]).toBe('2026-10-26'); // Monday
		expect(nov2026[41]).toBe('2026-12-06'); // Sunday

		const feb2027 = monthGridDays('2027-02-10');
		// Feb 1 2027 is Monday (weekdayIndex = 0), 28 days -> 28 <= 35 -> 35 cells
		expect(feb2027).toHaveLength(35);
		expect(feb2027[0]).toBe('2027-02-01');
	});

	it('builds Monday-to-Sunday week days around any anchor date', () => {
		const week = weekDays(REFERENCE);
		expect(week).toEqual([
			'2026-11-23',
			'2026-11-24',
			'2026-11-25',
			'2026-11-26',
			'2026-11-27',
			'2026-11-28',
			'2026-11-29'
		]);
	});

	it('shifts anchor cleanly across month boundaries with clamping', () => {
		expect(shiftAnchor('2026-01-31', 'month', 1)).toBe('2026-02-28');
		expect(shiftAnchor('2026-03-31', 'month', -1)).toBe('2026-02-28');
		expect(shiftAnchor('2026-11-25', 'week', 1)).toBe('2026-12-02');
		expect(shiftAnchor('2026-11-25', 'day', -1)).toBe('2026-11-24');
	});

	it('parses numeric delivery slots and ignores non-numeric labels', () => {
		expect(parseSlotHourRange('10:00-12:00')).toEqual({ startHour: 10, endHour: 12 });
		expect(parseSlotHourRange('09:30')).toEqual({ startHour: 9.5, endHour: 10.5 });
		expect(parseSlotHourRange('mañana')).toBeNull();
		expect(parseSlotHourRange(null)).toBeNull();
	});
});

describe('calendar event projection', () => {
	it('projects deliveries, derived prep tasks, and low-stock alerts', () => {
		const events = buildCalendarEvents({
			reference: REFERENCE,
			orders: [
				{
					id: 'ord-1',
					code: 'PED-001',
					customerName: 'Ana Pérez',
					status: 'confirmed',
					deliveryDate: '2026-11-27',
					deliverySlot: '10:00-12:00',
					total: 4500,
					paidTotal: 1500,
					deletedAt: null,
					itemsSummary: 'Tarta de queso'
				},
				{
					id: 'ord-2',
					code: 'PED-002',
					customerName: 'Cancelado',
					status: 'cancelled',
					deliveryDate: '2026-11-27',
					deliverySlot: null,
					total: 1000,
					paidTotal: 0,
					deletedAt: null,
					itemsSummary: ''
				}
			],
			ingredients: [
				{
					id: 'ing-1',
					name: 'Harina',
					unit: 'kg',
					minStock: 5,
					onHand: 2,
					reserved: 0,
					active: true
				},
				{
					id: 'ing-2',
					name: 'Azúcar',
					unit: 'kg',
					minStock: 2,
					onHand: 10,
					reserved: 0,
					active: true
				}
			]
		});

		const byDate = groupEventsByDate(events);

		// Today has the low-stock alert for Harina
		const todayEvents = byDate.get(REFERENCE) ?? [];
		expect(todayEvents).toHaveLength(1);
		expect(todayEvents[0]?.kind).toBe('stock_alert');

		// Day before delivery (2026-11-26) has the derived prep task
		const prepEvents = byDate.get('2026-11-26') ?? [];
		expect(prepEvents).toHaveLength(1);
		expect(prepEvents[0]).toMatchObject({
			kind: 'prep',
			orderId: 'ord-1',
			title: 'Preparar PED-001'
		});

		// Delivery day (2026-11-27) has only the live delivery, not the cancelled order
		const deliveryEvents = byDate.get('2026-11-27') ?? [];
		expect(deliveryEvents).toHaveLength(1);
		expect(deliveryEvents[0]).toMatchObject({
			kind: 'delivery',
			code: 'PED-001',
			pending: 3000,
			slot: { startHour: 10, endHour: 12 }
		});
	});

	it('uses explicit production orders and flags recipe shortfalls', () => {
		const events = buildCalendarEvents({
			reference: REFERENCE,
			orders: [
				{
					id: 'ord-1',
					code: 'PED-001',
					customerName: 'Ana Pérez',
					status: 'confirmed',
					deliveryDate: '2026-11-28',
					deliverySlot: null,
					total: 4000,
					paidTotal: 4000,
					deletedAt: null,
					itemsSummary: 'Tarta chocolate'
				}
			],
			productionOrders: [
				{
					id: 'prod-1',
					code: 'OP-001',
					productId: 'p-1',
					productName: 'Tarta chocolate',
					recipeId: 'rec-1',
					plannedQuantity: 2,
					status: 'planned',
					scheduledFor: '2026-11-27',
					orderId: 'ord-1',
					deletedAt: null
				}
			],
			ingredients: [
				{
					id: 'ing-choc',
					name: 'Chocolate',
					unit: 'kg',
					minStock: 0,
					onHand: 1,
					reserved: 0,
					active: true
				}
			],
			recipesById: new Map([
				[
					'rec-1',
					{
						recipe: { id: 'rec-1', yieldQuantity: 1, yieldUnit: 'unit' },
						lines: [{ ingredientId: 'ing-choc', quantity: 1, unit: 'kg', wastePercent: 0 }]
					}
				]
			])
		});

		// Does not duplicate a derived prep task when a production_order is linked
		const prepEvents = events.filter((e) => e.kind === 'prep');
		expect(prepEvents).toHaveLength(1);
		expect(prepEvents[0]).toMatchObject({
			productionOrderId: 'prod-1',
			date: '2026-11-27'
		});

		// Flags shortfall on the production date (needs 2 kg, only 1 kg available)
		const alerts = events.filter((e) => e.kind === 'stock_alert');
		expect(alerts).toHaveLength(1);
		expect(alerts[0]).toMatchObject({
			date: '2026-11-27',
			title: 'Falta Chocolate',
			severity: 'warn'
		});
	});
});
