import { defineConfig, devices } from '@playwright/test';

/**
 * E2E tests.
 *
 * Mobile-first: the app's primary surface is a tablet/phone on the shop floor,
 * so the default project is a small viewport and every desktop scenario is
 * explicit rather than the default.
 */
export default defineConfig({
	testDir: './tests/e2e',
	// The authenticated suite talks to the real project four scenarios at a
	// time; the slowest mobile flow can pass 30 s under that contention even
	// though it finishes in ~18 s on its own.
	timeout: 45_000,
	fullyParallel: true,
	retries: process.env.CI ? 2 : 0,
	reporter: process.env.CI ? [['github'], ['html', { openOnFailure: false }]] : 'list',

	use: {
		baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:4173',
		trace: 'retain-on-failure'
	},

	projects: [
		{
			name: 'mobile',
			use: { ...devices['Pixel 7'], channel: 'chromium' }
		},
		{
			name: 'desktop',
			use: { ...devices['Desktop Chrome'], channel: 'chromium' }
		}
	],

	webServer: process.env.E2E_BASE_URL
		? undefined
		: {
				command:
					'PUBLIC_SUPABASE_URL=https://placeholder.invalid PUBLIC_SUPABASE_ANON_KEY=placeholder-key-for-ci-validation-only npm run preview -- --port 4173 --host 127.0.0.1',
				url: 'http://127.0.0.1:4173',
				reuseExistingServer: !process.env.CI,
				timeout: 60_000
			}
});
