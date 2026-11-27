import { fail, redirect } from '@sveltejs/kit';
import { hasVerifiedSession } from '#lib/server/supabase/auth.js';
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

		// Server-side redirect: the browser goes straight to the app with the
		// new cookies, with or without JavaScript.
		redirect(303, '/dashboard');
	}
};

/**
 * Already signed in? Go straight to the dashboard.
 *
 * This runs before the login page is rendered, so a returning user never sees
 * the form flash and never pays for a second client-side navigation. The check
 * only verifies the JWT: the profile is loaded by the app layout it is heading
 * to, not here.
 */
export const load: PageServerLoad = async ({ locals }) => {
	if (await hasVerifiedSession(locals.supabase)) {
		redirect(307, '/dashboard');
	}

	return {};
};
