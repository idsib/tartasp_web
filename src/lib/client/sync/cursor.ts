/**
 * Composite sync cursor.
 *
 * A timestamp alone is not enough to page through `updated_at`: a bulk update
 * gives many rows the same value, and the rows after the 1000-row limit would
 * be skipped forever. The id breaks the tie, so the next pull starts exactly
 * after the last row received.
 */
export type PullCursor = { updatedAt: string; id: string };

/** Parse a stored cursor. Cursors written before this change held only a timestamp. */
export function parsePullCursor(value: string | undefined): PullCursor | null {
	if (!value) return null;
	const separator = value.indexOf('|');
	if (separator === -1) return { updatedAt: value, id: '' };
	return { updatedAt: value.slice(0, separator), id: value.slice(separator + 1) };
}

export function formatPullCursor(updatedAt: string, id: string): string {
	return `${updatedAt}|${id}`;
}

/**
 * PostgREST `or` filter for rows strictly after the cursor, or `null` when the
 * cursor predates the composite format and a plain `gt` is the only option.
 */
export function pullCursorFilter(cursor: PullCursor): string | null {
	if (!cursor.id) return null;
	return `updated_at.gt.${cursor.updatedAt},and(updated_at.eq.${cursor.updatedAt},id.gt.${cursor.id})`;
}
