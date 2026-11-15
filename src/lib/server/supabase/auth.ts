import type { SupabaseClient } from '@supabase/supabase-js';
import type { Tables } from './database.types.js';

/**
 * Session helpers.
 *
 * `safeGetSession` is the only way server code reads the current user. It is
 * "safe" because it validates the token against the server and returns `null`
 * on any failure instead of throwing — an expired session must degrade to
 * "not signed in", not to a 500.
 */

export type SessionUser = {
	id: string;
	email: string | null;
	profile: Tables<'profiles'> | null;
	role: Tables<'roles'> | null;
};

export function createSafeGetSession(client: SupabaseClient) {
	return async function safeGetSession() {
		const {
			data: { session }
		} = await client.auth.getSession();
		if (!session) return null;

		const {
			data: { user },
			error
		} = await client.auth.getUser();
		if (error || !user) return null;

		// Token is valid: fetch the profile that links it to the domain.
		const { data: profile } = await client
			.from('profiles')
			.select('*, role:roles(*)')
			.eq('id', user.id)
			.maybeSingle();

		return {
			session,
			user,
			profile: (profile as Tables<'profiles'> & { role: Tables<'roles'> | null }) ?? null
		} as const;
	};
}

/** Permission check, delegating to the PostgreSQL helper so there is one truth. */
export async function hasPermission(client: SupabaseClient, permission: string): Promise<boolean> {
	const { data, error } = await client.rpc('has_permission', { required_permission: permission });
	if (error) return false;
	return data === true;
}
