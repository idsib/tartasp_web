/**
 * Reactive network + sync state, with Svelte 5 runes.
 *
 * Exposed as a single `.svelte.ts` module (a shared reactive singleton) so
 * components can read `sync.online` and `sync.status` without a store
 * subscription and without a context provider.
 */

type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

class SyncState {
	online = $state(navigator.onLine);
	status = $state<SyncStatus>('idle');
	/** Human-readable last error, shown in the sync banner. */
	lastError = $state<string | null>(null);
	/** Timestamp of the last successful sync, ISO. */
	lastSyncAt = $state<string | null>(null);
	/** Number of mutations still waiting to reach the server. */
	pendingWrites = $state(0);

	#started = false;
	#watching = false;

	start(): void {
		if (this.#started || typeof window === 'undefined') return;
		this.#started = true;

		window.addEventListener('online', () => {
			this.online = true;
			this.status = 'idle';
		});

		window.addEventListener('offline', () => {
			this.online = false;
			this.status = 'offline';
		});

		// Flush the outbox when the tab regains focus: the most common moment
		// a kitchen tablet comes back within range.
		window.addEventListener('focus', () => {
			if (this.online) void this.sync();
		});

		void this.#watchPendingWrites();
	}

	/** Keep `pendingWrites` honest: it drives the "sin sincronizar" banners. */
	async #watchPendingWrites(): Promise<void> {
		if (this.#watching) return;
		this.#watching = true;

		const [{ liveQuery }, { db }] = await Promise.all([
			import('dexie'),
			import('#lib/client/db/db.js')
		]);

		liveQuery(() =>
			db.sync_queue.where('status').anyOf(['pending', 'in_flight', 'failed']).count()
		).subscribe({
			next: (count) => (this.pendingWrites = count),
			error: (error) => console.error('No se pudo contar la cola de sincronización', error)
		});
	}

	async sync(): Promise<void> {
		if (!this.online) return;
		this.status = 'syncing';
		try {
			const { syncNow } = await import('#lib/client/sync/engine.js');
			const outcome = await syncNow();
			this.lastError = outcome.failed > 0 ? `${outcome.failed} cambios pendientes` : null;
			if (outcome.online) this.lastSyncAt = new Date().toISOString();
			this.status = this.lastError ? 'error' : 'idle';
		} catch (error) {
			this.lastError = error instanceof Error ? error.message : String(error);
			this.status = 'error';
		}
	}
}

export const sync = new SyncState();
