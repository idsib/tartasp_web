/**
 * Unit tests.
 *
 * `happy-dom` is enough for everything that touches the DOM without a real
 * browser; E2E coverage lives in Playwright (`tests/e2e`).
 */
import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		include: ['tests/unit/**/*.test.ts'],
		environment: 'happy-dom',
		globals: true,
		setupFiles: ['tests/unit/setup.ts'],
		// Subpath imports (`#lib/*`) resolve through package.json, which vitest
		// reads from the project root by default.
		resolve: {
			preserveSymlinks: false
		}
	}
});
