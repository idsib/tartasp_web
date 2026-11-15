import { describe, expect, it } from 'vitest';
import { formatMoney, netFromGross, percentOf, splitEvenly, sumAmounts } from '#lib/core/money.js';

describe('money', () => {
	it('rejects non-integer amounts: money is integer minor units', () => {
		expect(() => splitEvenly(10.5, 2)).toThrow(TypeError);
	});

	it('splits an amount into equal parts, distributing the remainder first', () => {
		// 100 cents over 3 parts -> 34, 33, 33 (not 33.33 x 3)
		expect(splitEvenly(100, 3)).toEqual([34, 33, 33]);
		expect(splitEvenly(100, 3).reduce((a, b) => a + b, 0)).toBe(100);
	});

	it('computes a percentage without float drift', () => {
		// 21% of 1050 cents = 220.5 -> rounds to 221, not 220.49999...
		expect(percentOf(1050, 21)).toBe(221);
	});

	it('sums amounts and rejects floats', () => {
		expect(sumAmounts([100, 200, 300])).toBe(600);
		expect(() => sumAmounts([100, 0.5])).toThrow(TypeError);
	});

	it('derives the net amount from a gross and a tax rate', () => {
		expect(netFromGross(110, 10)).toBe(100);
		expect(netFromGross(0, 10)).toBe(0);
	});

	it('formats minor units for display', () => {
		// Grouping separators vary by ICU build (the test env omits them), so
		// the assertion accepts "1.234,56" and "1234,56" alike.
		expect(formatMoney(123456)).toMatch(/1\.?234,56/);
	});
});
