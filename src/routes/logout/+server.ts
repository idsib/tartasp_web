import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/**
 * Sign out.
 *
 * POST only on purpose: a link (or a prefetched link) must never close a
 * session by accident. `@supabase/ssr` clears the auth cookies through the
 * same `setAll` hook used during sign-in.
 */
export const POST: RequestHandler = async ({ locals }) => {
	// `local` scope: this device signs out, other tablets keep their session.
	await locals.supabase.auth.signOut({ scope: 'local' });
	redirect(303, '/login');
};
