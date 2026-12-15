import {
	db,
	getSyncCursor,
	SYNCED_TABLES,
	type OutboxEntry,
	type SyncedTableName
} from '#lib/client/db/db.js';
import { uuid } from '#lib/core/ids.js';
import { formatPullCursor, parsePullCursor, pullCursorFilter } from './cursor.js';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '#lib/server/supabase/database.types.js';

/**
 * Sync engine.
 *
 * Model: **read-through cache + write-behind queue** (the outbox pattern).
 *
 *  Reads  : `pull()` asks Supabase for rows changed since the last cursor and
 *           writes them into Dexie. The UI reads Dexie, so it always answers
 *           instantly and keeps working with no network.
 *  Writes : `enqueue()` persists the mutation locally (with a client-generated
 *           UUID) and then flushes to Supabase. The UI confirms immediately.
 *
 * Conflict policy: last-write-wins on `updated_at`. Explicitly documented and
 * deliberately simple: the quantities that actually need to be correct
 * (payments) are written server-side through SECURITY DEFINER functions, so the
 * client never has to merge arithmetic.
 */

/** After this many failed attempts an entry stays in the outbox and is surfaced. */
const MAX_ATTEMPTS = 5;

/**
 * Tables whose rows are never re-created after the fact. A replayed insert
 * must be a no-op (`ON CONFLICT DO NOTHING`) instead of an upsert, so it never
 * rewrites history. Updates still go through `applyMutation('update')`: the
 * table allows a soft-delete column only.
 */
const APPEND_ONLY_TABLES = new Set<string>(['payments']);

export type SyncOutcome = {
	pulled: number;
	pushed: number;
	failed: number;
	/** `true` when at least one request reached the server. */
	online: boolean;
	/** First server error encountered during push, if any. */
	error?: string | null;
	/** Writes the server refused for good; they were dropped and reverted locally. */
	rejected?: number;
	/** First permanent rejection message, if any. */
	rejectedError?: string | null;
	/** Tables whose pull failed; the local copy for those is stale. */
	pullFailed?: number;
};

export type EnqueueInput = {
	entityId: string;
	table: SyncedTableName;
	op: 'insert' | 'update' | 'delete';
	payload: Record<string, unknown>;
};

/** The slice of the Supabase query builder the engine actually uses. */
type MutationTarget = {
	upsert: (
		payload: Record<string, unknown>,
		options?: { onConflict: string; ignoreDuplicates?: boolean }
	) => Promise<unknown>;
	update: (payload: Record<string, unknown>) => {
		eq: (col: string, value: string) => Promise<unknown>;
	};
	delete: () => { eq: (col: string, value: string) => Promise<unknown> };
};

/**
 * Queue a mutation. The write is local and durable before anything else
 * happens, which is the whole guarantee the offline mode rests on.
 */
export async function enqueue(input: EnqueueInput): Promise<OutboxEntry> {
	if (!input.entityId) {
		// A missing id would silently become a no-op on the server, so it is a
		// programmer error, not an offline-recoverable one.
		throw new TypeError('enqueue() requires an entityId (client-generated UUID)');
	}

	const entry: OutboxEntry = {
		entityId: input.entityId,
		table: input.table,
		op: input.op,
		payload: input.payload,
		status: 'pending',
		attempts: 0,
		lastError: null,
		createdAt: new Date().toISOString()
	};

	await db.sync_queue.add(entry);

	// Fire and forget: a flush failure must not block the caller. The next
	// flush (or the one triggered on focus/online) picks it up.
	void flush();
	return entry;
}

/**
 * Serialise flushes.
 *
 * `enqueue()` and `sync()` both trigger a flush, often while the previous one
 * is still pushing. Without a queue, the second flush can see the new entry as
 * `in_flight` and skip it, leaving a failed write with no retry scheduled.
 */
let flushChain: Promise<void> = Promise.resolve();

/** Replay the outbox. Resolves once every pending item has been attempted. */
export function flush(): Promise<SyncOutcome> {
	const result = flushChain.then(() => flushOnce());
	flushChain = result.then(
		() => undefined,
		() => undefined
	);
	return result;
}

async function flushOnce(): Promise<SyncOutcome> {
	const outcome: SyncOutcome = { pulled: 0, pushed: 0, failed: 0, online: false, error: null };

	// `in_flight` means a previous session died mid-request. Now that flushes
	// are serialised, any such row is stale and safe to retry.
	const pending = await db.sync_queue
		.where('status')
		.anyOf(['pending', 'failed', 'in_flight'])
		.toArray();

	if (pending.length === 0) return outcome;

	const client = await getSupabaseClient();
	if (!client) return { ...outcome, failed: pending.length };

	// Replay in the order the writes were queued (`++id`), across tables. The
	// status index returns `failed` before `pending`, and grouping by table
	// reorders dependent writes: an invoice issued offline would reach the
	// server before its lines, which the issued-invoice guard then rejects.
	pending.sort((a, b) => (a.id ?? 0) - (b.id ?? 0));

	for (const entry of pending) {
		if (entry.id === undefined) continue;
		const target = client.from(entry.table) as unknown as MutationTarget;

		if (entry.attempts >= MAX_ATTEMPTS) {
			await db.sync_queue.update(entry.id, {
				status: 'failed',
				lastError: entry.lastError ?? 'demasiados intentos'
			});
			outcome.failed += 1;
			if (!outcome.error) outcome.error = entry.lastError ?? 'demasiados intentos';
			continue;
		}

		try {
			await db.sync_queue.update(entry.id, { status: 'in_flight' });
			await applyMutation(target, entry);
			await db.sync_queue.update(entry.id, { status: 'done', lastError: null });
			outcome.pushed += 1;
			outcome.online = true;
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			if (error instanceof ServerRejection) {
				// Retrying cannot change the answer: set the write aside and put
				// the server's version back in Dexie, so the screen shows what
				// really exists instead of a change that will never land.
				outcome.online = true;
				await db.sync_queue.update(entry.id, {
					status: 'rejected',
					attempts: entry.attempts + 1,
					lastError: message
				});
				await restoreFromServer(client, entry).catch((reason: unknown) =>
					console.error('No se pudo restaurar la fila rechazada', reason)
				);
				outcome.rejected = (outcome.rejected ?? 0) + 1;
				if (!outcome.rejectedError) outcome.rejectedError = message;
				continue;
			}
			await db.sync_queue.update(entry.id, {
				status: 'failed',
				attempts: entry.attempts + 1,
				lastError: message
			});
			outcome.failed += 1;
			if (!outcome.error) outcome.error = message;
		}
	}

	return outcome;
}

/**
 * Pull changes since the last cursor.
 *
 * Tables are fetched in parallel: each one has its own cursor, so a slow table
 * cannot hold the others back. `updated_at` is indexed server-side for exactly
 * this purpose; the cursor is advanced only after the local write commits, so
 * an interrupted pull simply resumes where it stopped.
 */
export async function pull(): Promise<SyncOutcome> {
	const outcome: SyncOutcome = { pulled: 0, pushed: 0, failed: 0, online: false };

	const client = await getSupabaseClient();
	if (!client) return outcome;

	const cursor = await getSyncCursor();

	const results = await Promise.all(
		SYNCED_TABLES.map(async (table) => ({
			table,
			result: await pullTable(client, table, cursor.lastPulledAt[table])
		}))
	);

	const failures: string[] = [];
	for (const { table, result } of results) {
		if (!result.ok) {
			failures.push(`${table}: ${result.error ?? 'error desconocido'}`);
			continue;
		}
		outcome.online = true;
		outcome.pulled += result.rows;
		if (result.newest) cursor.lastPulledAt[table] = result.newest;
	}

	if (failures.length > 0) {
		outcome.pullFailed = failures.length;
		outcome.error = `No se pudieron actualizar ${failures.join(', ')}`;
	}

	cursor.updatedAt = new Date().toISOString();
	await db.sync_cursor.put(cursor);
	return outcome;
}

type PullResult = {
	ok: boolean;
	rows: number;
	newest: string | null;
	error?: string;
};

/** Fetch and store one table. Never throws for a server error: the caller decides. */
async function pullTable(
	client: SupabaseClient<Database>,
	table: SyncedTableName,
	since: string | undefined
): Promise<PullResult> {
	// Each table keeps its own cursor: one slow table must not rewind (or
	// skip) the others, and the value always comes from the server's
	// `updated_at`, never from the device clock.
	const cursor = parsePullCursor(since);
	let builder = client.from(table).select('*');
	const filter = cursor ? pullCursorFilter(cursor) : null;
	if (filter) builder = builder.or(filter);
	else if (cursor) builder = builder.gt('updated_at', cursor.updatedAt);
	// Ascending order means a truncated batch advances the cursor to the
	// last row actually received, so the next pull continues where this
	// one stopped instead of skipping the tail.
	builder = builder
		.order('updated_at', { ascending: true })
		.order('id', { ascending: true })
		.limit(1000);

	const { data, error } = (await builder) as unknown as {
		data: Record<string, unknown>[] | null;
		error: { message: string } | null;
	};
	if (error) return { ok: false, rows: 0, newest: null, error: error.message };
	if (!data || data.length === 0) return { ok: true, rows: 0, newest: null };

	const store = (
		db as unknown as Record<
			string,
			{
				bulkGet: (keys: unknown[]) => Promise<(Record<string, unknown> | undefined)[]>;
				bulkPut: (rows: unknown[]) => Promise<void>;
			}
		>
	)[table];
	if (!store) {
		throw new Error(`no local table named ${table} (sync engine / Dexie schema mismatch)`);
	}
	const rows = data;

	// Last-write-wins, actually applied per row. A pull that started
	// before a local write can return the previous server version; writing
	// it blindly would undo an optimistic change (a payment or an
	// invoice soft-delete) until the next pull. Older rows are simply ignored.
	const current = await store.bulkGet(rows.map((row) => row.id));
	const fresh = rows.filter((row, index) => {
		const local = current[index];
		if (!local) return true;
		const localUpdated = typeof local.updated_at === 'string' ? local.updated_at : '';
		const remoteUpdated = typeof row.updated_at === 'string' ? row.updated_at : '';
		return remoteUpdated >= localUpdated;
	});

	await store.bulkPut(fresh);

	// Rows are ordered, so the last one is the furthest the next pull may start.
	const last = data[data.length - 1];
	const newestUpdated = typeof last?.updated_at === 'string' ? last.updated_at : null;
	const newestId = typeof last?.id === 'string' ? last.id : null;
	const newest = newestUpdated && newestId ? formatPullCursor(newestUpdated, newestId) : null;

	return { ok: true, rows: fresh.length, newest };
}

/** Full sync: push the outbox first, then pull. Order matters. */
export async function syncNow(): Promise<SyncOutcome> {
	const pushed = await flush();
	const pulled = await pull();
	return {
		pulled: pulled.pulled,
		pushed: pushed.pushed,
		failed: pushed.failed,
		online: pushed.online || pulled.online,
		error: pushed.error ?? pulled.error ?? null,
		rejected: pushed.rejected ?? 0,
		rejectedError: pushed.rejectedError ?? null,
		pullFailed: pulled.pullFailed ?? 0
	};
}

/**
 * Replace the local row with the server's after a rejected write. A row the
 * server never stored (a rejected insert) is removed locally.
 */
async function restoreFromServer(client: SupabaseClient<Database>, entry: OutboxEntry) {
	const store = (
		db as unknown as Record<
			string,
			{ put: (row: unknown) => Promise<unknown>; delete: (key: string) => Promise<void> }
		>
	)[entry.table];
	if (!store) return;

	const query = client.from(entry.table as SyncedTableName) as unknown as {
		select: (columns: string) => {
			eq: (column: string, value: string) => { maybeSingle: () => Promise<unknown> };
		};
	};
	const { data, error } = (await query
		.select('*')
		.eq('id', entry.entityId)
		.maybeSingle()) as unknown as {
		data: Record<string, unknown> | null;
		error: { message: string } | null;
	};
	if (error) throw new Error(error.message);
	if (data) await store.put(data);
	else await store.delete(entry.entityId);
}

/** Reset exhausted outbox entries so a manual retry or reconnect pushes them again. */
export async function resetFailedOutbox(): Promise<number> {
	const failed = await db.sync_queue.where('status').equals('failed').toArray();
	for (const entry of failed) {
		if (entry.id !== undefined) {
			await db.sync_queue.update(entry.id, { status: 'pending', attempts: 0 });
		}
	}
	return failed.length;
}

/** Supabase resolves with `{ error }` instead of rejecting; never ignore it. */
type MutationResult = { error?: { message?: string; code?: string } | null } | null;

/**
 * A write PostgreSQL refused on its merits. Retrying sends the same row and
 * gets the same answer, unlike a network or auth failure.
 *
 *  22xxx data exception · 23xxx integrity (unique, check, FK) ·
 *  42501 RLS / privilege · P0001 `raise exception` in a guard trigger
 */
class ServerRejection extends Error {}

function isPermanentRejection(code: string | undefined): boolean {
	// Only 42501 from class 42: an undefined table or column (42P01, 42703)
	// means the database is behind this app, and must stay retryable until
	// the migration lands.
	return code !== undefined && (/^(22|23|P0)/.test(code) || code === '42501');
}

/** Apply one outbox entry to Supabase. */
async function applyMutation(target: MutationTarget, entry: OutboxEntry): Promise<void> {
	let result: MutationResult;

	switch (entry.op) {
		case 'insert': {
			// Server-owned timestamps: sending the device clock lets an ahead
			// tablet push another device's pull cursor into the future.
			const payload = { ...entry.payload };
			delete payload.created_at;
			delete payload.updated_at;
			result = (await target.upsert(
				{ ...payload, id: entry.entityId },
				{ onConflict: 'id', ignoreDuplicates: APPEND_ONLY_TABLES.has(entry.table) }
			)) as MutationResult;
			break;
		}
		case 'update': {
			// A real UPDATE, not an upsert: the ledger allows soft deletes
			// (`deleted_at`) but the append-only INSERT must never be replayed
			// as an insert with `ignoreDuplicates`. It also lets callers queue
			// a partial payload without carrying every NOT NULL column.
			result = (await target.update(entry.payload).eq('id', entry.entityId)) as MutationResult;
			break;
		}
		case 'delete': {
			result = (await target.delete().eq('id', entry.entityId)) as MutationResult;
			break;
		}
		default: {
			throw new TypeError(`unknown outbox op: ${String((entry as OutboxEntry).op)}`);
		}
	}

	// The Supabase client reports failures in the resolved value, so an
	// unchecked `await` would mark a rejected write as `done`. Throwing here
	// leaves it in the outbox as `failed`, which the sync banner surfaces.
	if (result?.error) {
		const message = result.error.message ?? 'Supabase rejected the write';
		throw isPermanentRejection(result.error.code)
			? new ServerRejection(message)
			: new Error(message);
	}
}

/**
 * Lazy import so this module can load in a unit-test environment without
 * pulling the browser Supabase client (which requires PUBLIC_SUPABASE_URL).
 */
async function getSupabaseClient(): Promise<SupabaseClient<Database> | null> {
	try {
		const module = await import('#lib/client/supabase/browser.js');
		return module.supabase;
	} catch {
		return null;
	}
}

/** Mint an id for a new local entity. Always client-side, always a UUID. */
export function newEntityId(): string {
	return uuid();
}
