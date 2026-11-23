import { createSupabaseServerClient } from '#lib/server/supabase/client.js';
import { createSafeGetSession } from '#lib/server/supabase/auth.js';
import type { Handle } from '@sveltejs/kit/hooks';

/**
 * One Supabase client per request, bound to that request's cookies.
 *
 * `@supabase/ssr` needs both `getAll` and `setAll`; `setAll` may be called with
 * several cookies at once (refresh tokens arrive in pairs), so it writes them
 * through `event.cookies.set` individually.
 */
export const handle: Handle = async ({ event, resolve }) => {
	event.locals.supabase = createSupabaseServerClient({
		getAll: () => event.cookies.getAll(),
		setAll: (cookiesToSet) => {
			for (const { name, value, options } of cookiesToSet) {
				try {
					event.cookies.set(name, value, { path: '/', ...options });
				} catch (error) {
					// SvelteKit rejects cookie writes once the response has been
					// generated. Auth state notifications can land in that window
					// (e.g. a session event fired just after an action finished), and
					// an unhandled rejection here takes the whole dev server down.
					// The write is redundant in most of those cases, so we skip it.
					console.warn(
						'[supabase-auth] cookie write skipped after response:',
						name,
						(error as Error).message
					);
				}
			}
		}
	});

	event.locals.safeGetSession = createSafeGetSession(event.locals.supabase);

	// Refresh *before* the response exists.
	//
	// @supabase/ssr persists rotated tokens through `setAll`, and SvelteKit
	// only accepts cookie writes until the response is generated. When the
	// refresh is triggered lazily from a load/action, the write can land in
	// that forbidden window (see the warning in `setAll` below) and the new
	// refresh token is lost. The browser then keeps the old one, which the
	// server has already rotated and revoked, so its next refresh fails and
	// the session is dropped. Doing it here makes the write deterministic.
	try {
		await event.locals.supabase.auth.getSession();
	} catch (error) {
		console.warn('[supabase-auth] session refresh failed:', (error as Error).message);
	}

	return resolve(event, {
		filterSerializedResponseHeaders(name) {
			// Supabase storage responses carry content-range, needed by image tags.
			return name === 'content-range' || name === 'x-supabase-api-version';
		}
	});
};
