/**
 * Reactive network + sync state, with Svelte 5 runes.
 *
 * Exposed as a single `.svelte.ts` module (a shared reactive singleton) so
 * components can read `sync.online` and `sync.status` without a store
 * subscription and without a context provider.
 */

type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';

class SyncState {
	// On the server (SSR) `navigator.onLine` is undefined; reading it as
	// "offline" painted "Sin conexión" on every first render until hydration.
	// Assume online there; `start()` corrects it from the real browser value.
	online = $state(typeof navigator === 'undefined' || navigator.onLine !== false);
	status = $state<SyncStatus>('idle');
	/** Human-readable last error, shown in the sync banner. */
	lastError = $state<string | null>(null);
	/** Specific server error detail from the last failed outbox entry, if any. */
	lastDetail = $state<string | null>(null);
	/** Timestamp of the last successful sync, ISO. */
	lastSyncAt = $state<string | null>(null);
	/** Number of mutations still waiting to reach the server. */
	pendingWrites = $state(0);

	#started = false;
	#watching = false;
	/** Share one sync between every caller that asks while it is running. */
	#inflight: Promise<void> | null = null;

	start(): void {
		if (this.#started || typeof window === 'undefined') return;
		this.#started = true;
		this.online = navigator.onLine;
		if (!this.online) this.status = 'offline';

		window.addEventListener('online', () => {
			this.online = true;
			this.status = 'idle';
			void this.retry();
		});

		window.addEventListener('offline', () => {
			this.online = false;
			this.status = 'offline';
		});

		// Flush the outbox when the tab regains focus or becomes visible.
		window.addEventListener('focus', () => {
			if (this.online) void this.sync();
		});

		document.addEventListener('visibilitychange', () => {
			if (document.visibilityState === 'visible' && this.online) void this.sync();
		});

		// Background poll so changes from other devices arrive automatically.
		window.setInterval(() => {
			if (this.online && document.visibilityState === 'visible') void this.sync();
		}, 60_000);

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

	sync(): Promise<void> {
		if (!this.online) return Promise.resolve();
		// One network round-trip at a time: a second caller joins the one
		// already running instead of duplicating every table pull. A later
		// navigation always starts a fresh sync, so data written by a server
		// action is never left waiting on a timer.
		if (this.#inflight) return this.#inflight;

		this.#inflight = this.#run().finally(() => {
			this.#inflight = null;
		});
		return this.#inflight;
	}

	/** Reset failed outbox entries and sync immediately. */
	async retry(): Promise<void> {
		if (!this.online) return;
		// A background sync may already be running with the outbox it read
		// before the reset; joining it would push nothing. Let it finish first.
		if (this.#inflight) await this.#inflight;
		const { resetFailedOutbox } = await import('#lib/client/sync/engine.js');
		await resetFailedOutbox();
		await this.sync();
	}

	async #run(): Promise<void> {
		this.status = 'syncing';
		try {
			const { syncNow } = await import('#lib/client/sync/engine.js');
			const outcome = await syncNow();
			const rejected = outcome.rejected ?? 0;
			if (outcome.failed > 0) {
				this.lastError =
					outcome.failed === 1
						? '1 cambio sin sincronizar'
						: `${outcome.failed} cambios sin sincronizar`;
				this.lastDetail = outcome.error ?? null;
			} else if ((outcome.pullFailed ?? 0) > 0) {
				this.lastError = 'No se pudieron actualizar los datos';
				this.lastDetail = outcome.error ?? null;
			} else if (rejected > 0) {
				// Shown once: the change was undone locally and will not retry.
				this.lastError =
					rejected === 1
						? 'El servidor rechazó 1 cambio y se ha deshecho'
						: `El servidor rechazó ${rejected} cambios y se han deshecho`;
				this.lastDetail = outcome.rejectedError ?? null;
			} else {
				this.lastError = null;
				this.lastDetail = null;
			}
			if (outcome.online) this.lastSyncAt = new Date().toISOString();
			this.status = this.lastError ? 'error' : 'idle';
		} catch (error) {
			this.lastError = error instanceof Error ? error.message : String(error);
			this.lastDetail = this.lastError;
			this.status = 'error';
		}
	}
}

export const sync = new SyncState();
