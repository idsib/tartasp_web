import type { PageServerLoad } from './$types';

/**
 * Dashboard shell.
 *
 * Only the session travels from the server: every figure on the home screen is
 * read from Dexie (the offline cache), so the page renders instantly, works
 * without network and refreshes itself as the sync engine pulls changes.
 *
 * NOTE: the resolved `user` shape mirrors the one produced by the `(app)`
 * layout so pages can consume `data.user.*` without re-mapping.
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
