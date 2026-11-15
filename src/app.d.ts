// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			/**
			 * Supabase client bound to the current request's cookies. Access is
			 * enforced by PostgreSQL Row Level Security, so this client is safe
			 * to hand to server load functions and form actions.
			 */
			supabase: import('@supabase/supabase-js').SupabaseClient<
				import('#lib/server/supabase/database.types.js').Database
			>;

			/**
			 * Authenticated user + profile, or `null` when not signed in.
			 * Obtained via `safeGetSession()` so an expired/invalid token never
			 * throws during SSR.
			 */
			safeGetSession: () => Promise<{
				session: import('@supabase/supabase-js').Session;
				user: import('@supabase/supabase-js').User;
				profile:
					| (import('#lib/server/supabase/database.types.js').Tables<'profiles'> & {
							role: import('#lib/server/supabase/database.types.js').Tables<'roles'> | null;
					  })
					| null;
			} | null>;
		}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
