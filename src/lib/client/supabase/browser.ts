import { createBrowserClient } from '@supabase/ssr';
import { PUBLIC_SUPABASE_ANON_KEY, PUBLIC_SUPABASE_URL } from '$app/env/public';
import type { Database } from '#lib/server/supabase/database.types.js';

/**
 * Browser Supabase client.
 *
 * Uses `$app/env/public` values, which are inlined at build time and are safe
 * to expose: Row Level Security on the server is what protects the data, not
 * the secrecy of the anon key.
 */
export const supabase = createBrowserClient<Database>(
	PUBLIC_SUPABASE_URL,
	PUBLIC_SUPABASE_ANON_KEY
);
