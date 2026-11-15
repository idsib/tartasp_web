import type { PageServerLoad } from './$types';

/**
 * Dashboard.
 *
 * Phase 0 reads nothing yet — there is no data in the database. The load
 * function exists so the route has the right shape from day one: everything
 * the dashboard needs will be fetched here, server-side, in one round-trip.
 */
export const load: PageServerLoad = async ({ locals }) => {
	const session = await locals.safeGetSession();
	return {
		session: session ? { fullName: session.profile?.full_name ?? session.user.email } : null
	};
};
