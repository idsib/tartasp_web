import { createServerClient } from '@supabase/ssr';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_ANON_KEY, PUBLIC_SUPABASE_URL } from '$app/env/public';
import { SUPABASE_SERVICE_ROLE_KEY } from '$app/env/private';
import type { Database } from './database.types.js';

export type SupabaseClientForServer = SupabaseClient<Database>;

export const SUPABASE_URL = PUBLIC_SUPABASE_URL;
export const SUPABASE_ANON_KEY = PUBLIC_SUPABASE_ANON_KEY;

/** Factory shared by hooks.server.ts and every server-side client creation. */
export function createSupabaseServerClient(cookies: {
	getAll: () => { name: string; value: string }[];
	setAll: (cookies: { name: string; value: string; options: object }[]) => void;
}): SupabaseClientForServer {
	return createServerClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY, {
		cookies: {
			getAll: cookies.getAll,
			setAll: (toSet) => cookies.setAll(toSet)
		}
	});
}

/**
 * Admin client that bypasses Row Level Security.
 *
 * Only for server-side maintenance jobs (seeding, backfills, admin UIs).
 * It exists here so the guard is in one place: callers must state why they
 * need it, and the app throws rather than silently falling back to it.
 */
export function createSupabaseAdminClient(): SupabaseClient<Database> {
	const key = SUPABASE_SERVICE_ROLE_KEY;
	if (!key) {
		throw new Error(
			'SUPABASE_SERVICE_ROLE_KEY is not set. ' +
				'The admin client is only needed for maintenance jobs; leave it empty if you are not running one.'
		);
	}
	return createClient<Database>(SUPABASE_URL, key, {
		auth: { autoRefreshToken: false, persistSession: false }
	});
}
