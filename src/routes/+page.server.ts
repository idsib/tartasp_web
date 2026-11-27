import { redirect } from '@sveltejs/kit';
import { hasVerifiedSession } from '#lib/server/supabase/auth.js';
import type { PageServerLoad } from './$types';

/**
 * Landing page.
 *
 * Staff with a live session skip the marketing screen and land in the app.
 * Only the JWT is verified here; the profile is loaded by the app layout on
 * the next request, so no query is spent just to decide the redirect.
 */
export const load: PageServerLoad = async ({ locals }) => {
	if (await hasVerifiedSession(locals.supabase)) {
		redirect(307, '/dashboard');
	}

	return {};
};
