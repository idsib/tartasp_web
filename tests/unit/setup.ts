/**
 * Global test setup: only what every unit test needs.
 *
 * Dexie requires a real (fake) IndexedDB in the test environment. If a test
 * module imports `#lib/client/db/db.js`, it needs this shim, provided by
 * `fake-indexeddb`. It is not installed yet because Phase 0 has no tests that
 * touch Dexie; the import is written here so the wiring is visible.
 */
export {};
