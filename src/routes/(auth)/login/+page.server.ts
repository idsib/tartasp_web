import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

/**
 * Sign-in with email and password (Supabase Auth).
 *
 * There is deliberately no sign-up: staff accounts are provisioned by an
 * administrator, so a stray email can never become an admin.
 */
export const actions: Actions = {
	signin: async ({ request, locals }) => {
		const formData = await request.formData();
		const email = String(formData.get('email') ?? '').trim();
		const password = String(formData.get('password') ?? '');

		if (!email || !password) {
			return fail(400, { email, error: 'Introduce el email y la contraseña' });
		}

		const { error } = await locals.supabase.auth.signInWithPassword({
			email,
			password
		});

		if (error) {
			return fail(401, { email, error: 'Credenciales incorrectas' });
		}

		return { success: true };
	}
};

/** Already signed in? Go straight to the dashboard. */
export const load: PageServerLoad = async ({ locals }) => {
	const session = await locals.safeGetSession();
	if (session) {
		return { alreadySignedIn: true };
	}
	return { alreadySignedIn: false };
};
