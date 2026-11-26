/**
 * Date and time helpers.
 *
 * Production and delivery scheduling is date-based, and "today" must be the
 * bakery's local day, never a UTC artefact that shifts at midnight. All
 * helpers here work on ISO date strings (`yyyy-mm-dd`) unless a timestamp is
 * explicitly requested.
 */

/** ISO date string for a given `Date`, in the machine's local timezone. */
export function toIsoDate(date: Date): string {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `${year}-${month}-${day}`;
}

/** Today's date as `yyyy-mm-dd` in local time. */
export function today(): string {
	return toIsoDate(new Date());
}

/** Parse an ISO date string into a local-midnight `Date`. */
export function fromIsoDate(iso: string): Date {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
		throw new RangeError(`invalid ISO date: ${iso}`);
	}
	return new Date(`${iso}T00:00:00`);
}

/** Add `days` to an ISO date string, keeping the same local calendar day. */
export function addDays(iso: string, days: number): string {
	const date = fromIsoDate(iso);
	date.setDate(date.getDate() + days);
	return toIsoDate(date);
}

/** Whole-day difference between two ISO dates (b - a), calendar-based. */
export function diffInDays(a: string, b: string): number {
	const start = fromIsoDate(a).getTime();
	const end = fromIsoDate(b).getTime();
	return Math.round((end - start) / 86_400_000);
}

/** Human label for a date, in Spanish, without a year when it is the current one. */
export function formatDateLabel(iso: string, locale = 'es-ES'): string {
	const date = fromIsoDate(iso);
	return new Intl.DateTimeFormat(locale, {
		weekday: 'short',
		day: 'numeric',
		month: 'short'
	}).format(date);
}

/** Relative day label ("hoy", "mañana", "en 3 días", "hace 2 días"). */
export function relativeDayLabel(iso: string, reference = today()): string {
	const delta = diffInDays(reference, iso);
	if (delta === 0) return 'hoy';
	if (delta === 1) return 'mañana';
	if (delta === -1) return 'ayer';
	return delta > 0 ? `en ${delta} días` : `hace ${Math.abs(delta)} días`;
}

/** Format a UTC timestamp for display, in Spanish. */
export function formatTimestamp(iso: string, locale = 'es-ES'): string {
	return new Intl.DateTimeFormat(locale, {
		dateStyle: 'short',
		timeStyle: 'short'
	}).format(new Date(iso));
}

/** Clock time of a timestamp ("10:43"), in the bakery's local timezone. */
export function formatTime(iso: string, locale = 'es-ES'): string {
	return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(
		new Date(iso)
	);
}

/** Short weekday name (Mon..Sun) for a date, 0 = Monday. */
export function weekdayIndex(iso: string): number {
	const day = fromIsoDate(iso).getDay();
	return (day + 6) % 7;
}
