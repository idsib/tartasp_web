import { describe, expect, it } from 'vitest';
import { formatPullCursor, parsePullCursor, pullCursorFilter } from '#lib/client/sync/cursor.js';

describe('pull cursor', () => {
	it('round-trips a timestamp and id', () => {
		const value = formatPullCursor('2026-12-15T08:00:00.123456+00:00', 'abc-123');
		expect(value).toBe('2026-12-15T08:00:00.123456+00:00|abc-123');
		expect(parsePullCursor(value)).toEqual({
			updatedAt: '2026-12-15T08:00:00.123456+00:00',
			id: 'abc-123'
		});
	});

	it('keeps a legacy timestamp usable', () => {
		expect(parsePullCursor('2026-12-15T08:00:00+00:00')).toEqual({
			updatedAt: '2026-12-15T08:00:00+00:00',
			id: ''
		});
		expect(parsePullCursor(undefined)).toBeNull();
	});

	it('filters strictly after the timestamp and id pair', () => {
		expect(pullCursorFilter({ updatedAt: '2026-12-15T08:00:00+00:00', id: 'abc-123' })).toBe(
			'updated_at.gt.2026-12-15T08:00:00+00:00,and(updated_at.eq.2026-12-15T08:00:00+00:00,id.gt.abc-123)'
		);
		expect(pullCursorFilter({ updatedAt: '2026-12-15T08:00:00+00:00', id: '' })).toBeNull();
	});
});
