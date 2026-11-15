import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';

/**
 * Guard for the authenticated area.
 *
 * The `(app)` group holds every section that requires a session, so the check
 * lives here once instead of being repeated in each section's layout.
 */
export const load: LayoutServerLoad = async ({ locals }) => {
	const session = await locals.safeGetSession();
	if (!session) redirect(307, '/login');

	return {
		user: {
			id: session.user.id,
			email: session.user.email,
			fullName: session.profile?.full_name ?? session.user.email ?? 'Usuario',
			role: session.profile?.role?.name ?? null,
			permissions: session.profile?.role?.permissions ?? []
		}
	};
};
