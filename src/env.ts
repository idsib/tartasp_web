import { building } from '$app/env';
import { defineEnvVars } from '@sveltejs/kit/env';
import * as z from 'zod';

/**
 * Environment variables for Pasteleria Manager (SvelteKit 3 model).
 *
 * Every variable is declared here once. Values are read with
 * `$app/env/private` (server) or `$app/env/public` (browser) — never from
 * `process.env` in application code.
 *
 * NO CREDENTIALS ARE INVENTED HERE. `.env.example` ships with empty values;
 * the app refuses to start until real values are supplied, which surfaces a
 * clear error instead of a cryptic runtime failure.
 *
 * Supabase keys, in plain terms:
 *  - PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_ANON_KEY: safe to expose. Access is
 *    enforced by Row Level Security on the server, not by keeping them secret.
 *  - SUPABASE_SERVICE_ROLE_KEY: bypasses RLS entirely. Server-only, never
 *    bundled, never committed.
 */
export const variables = defineEnvVars({
	PUBLIC_SUPABASE_URL: {
		public: true,
		description: 'Project URL of the Supabase instance, e.g. https://<ref>.supabase.co',
		schema: z.url()
	},

	PUBLIC_SUPABASE_ANON_KEY: {
		public: true,
		description: 'Supabase anon (public) key. Safe for the browser: protected by RLS.',
		schema: z.string().min(20)
	},

	/**
	 * Optional on purpose: only the admin (server-side maintenance) client uses
	 * it. Guarded explicitly where it is consumed so the regular app still runs
	 * without it.
	 */
	SUPABASE_SERVICE_ROLE_KEY: {
		description: 'Supabase service_role key. Server-only, bypasses RLS. Never expose.',
		schema: building ? z.optional(z.string()) : z.optional(z.string())
	},

	SYNC_POLL_INTERVAL_SECONDS: {
		description: 'Seconds between background sync polls. Defaults to 60 in the sync engine.',
		// A plain function instead of `z.coerce`: coercion widens the input type
		// to `unknown`, which does not satisfy the env var contract (string | undefined).
		schema: (value) => {
			if (!value) return undefined;
			const parsed = Number(value);
			if (!Number.isInteger(parsed) || parsed < 5 || parsed > 3600) {
				throw new Error('SYNC_POLL_INTERVAL_SECONDS must be an integer between 5 and 3600');
			}
			return parsed;
		}
	}
});
