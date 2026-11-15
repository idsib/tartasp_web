import type { Unit } from '#lib/core/units.js';

/**
 * Shared, cross-domain value objects.
 *
 * These are intentionally minimal: they describe the shape of data that every
 * domain module needs (customers, contacts, addresses) without coupling any
 * two domains to each other.
 */

export type Contact = {
	/** Free-form label, e.g. "Almacén" or "Madre". */
	label: string;
	name?: string;
	phone?: string;
	email?: string;
};

export type PostalAddress = {
	line1: string;
	line2?: string;
	city: string;
	postalCode: string;
	/** ISO 3166-1 alpha-2, default `ES`. */
	country?: string;
};

/** UUID v4 as produced by `uuid()` / PostgreSQL `gen_random_uuid()`. */
export type EntityId = string;

/** ISO `yyyy-mm-dd`. */
export type IsoDate = string;

/** ISO 8601 instant, as stored in PostgreSQL `timestamptz`. */
export type IsoTimestamp = string;

/**
 * Base shape of every domain entity that participates in synchronisation.
 *
 * `updatedAt` drives last-write-wins conflict resolution; `createdAt` is
 * informational. `deletedAt` marks soft deletes so that tombstones can be
 * propagated to offline clients instead of leaving stale rows behind.
 */
export type SyncedEntity = {
	id: EntityId;
	createdAt: IsoTimestamp;
	updatedAt: IsoTimestamp;
	deletedAt: IsoTimestamp | null;
};

/** Helper to build the auditing columns for a new entity. */
export function auditColumns(now: IsoTimestamp = new Date().toISOString()) {
	return { createdAt: now, updatedAt: now, deletedAt: null as IsoTimestamp | null };
}

/** Human-readable label for a unit, used in tables and printouts. */
export function unitLabel(unit: Unit): string {
	return unit;
}
