import type { PageServerLoad } from './$types';

/**
 * Dashboard.
 *
 * Phase 0 reads nothing yet — there is no data in the database. The load
 * function exists so the route has the right shape from day one: everything
 * the dashboard needs will be fetched here, server-side, in one round-trip.
 *
 * NOTE: the resolved `user` shape mirrors the one produced by the
 * `(app)` layout so pages can consume `data.user.*` without re-mapping.
 */
export const load: PageServerLoad = async ({ locals }) => {
	const session = await locals.safeGetSession();
	const fullName = session?.profile?.full_name ?? session?.user.email ?? 'Usuario';
	return {
		user: {
			id: session?.user.id ?? '',
			email: session?.user.email ?? '',
			fullName,
			role: session?.profile?.role?.name ?? null,
			permissions: session?.profile?.role?.permissions ?? []
		}
	};
};
