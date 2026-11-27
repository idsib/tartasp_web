import type { SupabaseClient } from '@supabase/supabase-js';
import type { Tables } from './database.types.js';

/**
 * Session helpers.
 *
 * `safeGetSession` is the only way server code reads the current user. It is
 * "safe" because it validates the token and returns `null` on any failure
 * instead of throwing — an expired session must degrade to "not signed in",
 * not to a 500.
 *
 * It is also memoised **per request**: layouts, pages and actions call it
 * several times while rendering one response, and without the cache each call
 * would verify the JWT and fetch the profile again. The promise is stored, not
 * the value, so concurrent callers share the same in-flight request.
 */

export type SessionUser = {
	id: string;
	email: string | null;
	profile: Tables<'profiles'> | null;
	role: Tables<'roles'> | null;
};

export type SafeSession = {
	user: { id: string; email: string | null };
	profile: (Tables<'profiles'> & { role: Tables<'roles'> | null }) | null;
};

/** Quick check for redirects: verifies the JWT, skips the profile query. */
export async function hasVerifiedSession(client: SupabaseClient): Promise<boolean> {
	const { data, error } = await client.auth.getClaims();
	return !error && Boolean(data?.claims?.sub);
}

export function createSafeGetSession(client: SupabaseClient) {
	let pending: Promise<SafeSession | null> | null = null;

	async function read(): Promise<SafeSession | null> {
		// `getClaims()` reads the session cookie, verifies the JWT locally when
		// the project signs with asymmetric keys (no round-trip to Auth) and
		// falls back to the Auth server for legacy HS256 tokens. Expired tokens
		// are refreshed first. Returning `{ data: null }` means "no session".
		const { data: claims, error } = await client.auth.getClaims();
		if (error || !claims?.claims?.sub) return null;

		// Identity comes from the verified claims, never from the unverified
		// `session.user` object that Supabase warns about.
		const userId = claims.claims.sub;
		const email = typeof claims.claims.email === 'string' ? claims.claims.email : null;

		// Token is valid: fetch the profile that links it to the domain.
		const { data: profile } = await client
			.from('profiles')
			.select('*, role:roles(*)')
			.eq('id', userId)
			.maybeSingle();

		return {
			user: { id: userId, email },
			profile: (profile as Tables<'profiles'> & { role: Tables<'roles'> | null }) ?? null
		} as const;
	}

	return function safeGetSession() {
		pending ??= read();
		return pending;
	};
}

/** Permission check, delegating to the PostgreSQL helper so there is one truth. */
export async function hasPermission(client: SupabaseClient, permission: string): Promise<boolean> {
	const { data, error } = await client.rpc('has_permission', { required_permission: permission });
	if (error) return false;
	return data === true;
}
