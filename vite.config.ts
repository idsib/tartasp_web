import adapter from '@sveltejs/adapter-auto';
import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

/**
 * Pasteleria Manager — SvelteKit 3 configuration.
 *
 * Kit 3 no longer supports `svelte.config.js`: every option that used to live
 * under `config.kit.*` is now a top-level option of the `sveltekit()` plugin.
 */
export default defineConfig({
	plugins: [
		// Tailwind v4: CSS-first, no tailwind.config.js, no PostCSS chain.
		tailwindcss(),

		sveltekit({
			// Force runes mode for this project, except for libraries.
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// adapter-auto detects Vercel / Netlify at build time.
			// Swap for adapter-node when self-hosting, or adapter-vercel/adapter-netlify to pin.
			adapter: adapter(),

			paths: {
				// Reflects the public origin; used for CSRF on form submissions and
				// remote function calls. adapter-auto keeps this in sync with the platform.
				origin: undefined
			},

			version: {
				// SvelteKit 3 polls every hour by default; tighten it so the
				// service worker picks up new deployments on the shop floor quickly.
				pollInterval: 15 * 60 * 1000
			},

			// The service worker is excluded from the main TS project and gets its
			// own one at src/service-worker/tsconfig.json — see that file.
			serviceWorker: {
				register: true
			}
		})
	]
});
