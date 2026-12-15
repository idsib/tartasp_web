import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { asset, resolve } from '$app/paths';
import { self } from '$app/service-worker';

/**
 * Native SvelteKit 3 service worker.
 *
 * Kit 3 removed the legacy `$service-worker` module; the build metadata now
 * comes from `$app/manifest` (precachable files), `$app/env` (deploy version)
 * and `$app/paths` (absolute URLs). No Workbox, no extra dependency: the
 * service worker is bundled and registered by SvelteKit itself.
 *
 * Strategy:
 *  - Precache the app shell (all immutable Vite output + `static/` assets).
 *    This makes the PWA start with no network after the first visit, which is
 *    the whole point for use in a kitchen or cold room.
 *  - Navigation requests: network first, fall back to the cached shell.
 *  - Immutable build assets: cache first (they are content-hashed, so a cache
 *    hit is always correct).
 *  - Everything else: network only. Pages and their data belong to one signed-in
 *    person and must never be replayed from a shared cache.
 *
 * Domain data is NOT cached here. That is Dexie's (IndexedDB) job: the sync
 * engine in `#lib/client/sync` owns read-through caching and the write queue,
 * keeping transport concerns out of the service worker.
 */

const CACHE = `tartasp-shell-${version}`;

/** Absolute pathnames of every file that can be served offline. */
const PRECACHE = [
	...immutable.map((entry) => resolve(entry.path)),
	...assets.map((entry) => resolve(entry.path)),
	// App shell, always served offline. Fetch it without the session cookie: an
	// install while signed in would otherwise cache the dashboard under `/`.
	new Request(resolve(''), { credentials: 'omit' }),
	asset('manifest.webmanifest')
];

self.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(CACHE);
			// The shell must be there or the PWA is useless offline: fail loudly.
			await cache.addAll(PRECACHE);
		})()
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			for (const key of await caches.keys()) {
				if (key !== CACHE) await caches.delete(key);
			}
			await self.clients.claim();
		})()
	);
});

self.addEventListener('fetch', (event) => {
	const request = event.request;
	if (request.method !== 'GET') return;

	const url = new URL(request.url);
	// Same-origin only: never try to satisfy cross-origin (Supabase REST/auth)
	// requests from the shell cache — those must go to the network or fail so
	// the sync layer can react.
	if (url.origin !== self.location.origin) return;

	event.respondWith(handle(request));
});

async function handle(request: Request): Promise<Response> {
	const cache = await caches.open(CACHE);
	const url = new URL(request.url);

	// Immutable, content-hashed build output: cache first.
	if (immutable.some((entry) => resolve(entry.path) === url.pathname)) {
		const hit = await cache.match(url.pathname);
		if (hit) return hit;
	}

	// Everything else: network only. Caching a page here leaks it to the next
	// person who opens the app on this device.
	try {
		return await fetch(request);
	} catch {
		const hit = (await cache.match(request)) ?? (await cache.match(resolve('')));
		if (hit) return hit;
		throw new Error(`offline and not cached: ${url.pathname}`);
	}
}
