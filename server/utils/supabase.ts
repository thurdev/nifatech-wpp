import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/**
 * Server-side Supabase client using the SERVICE ROLE key.
 *
 * This bypasses RLS, so it must ONLY ever be used from server routes — never
 * exposed to the browser. All customer/order/auth access flows through here.
 */
export function useSupabase(): SupabaseClient {
  if (client) return client;

  const config = useRuntimeConfig();
  const url = config.supabaseUrl as string;
  const key = config.supabaseServiceKey as string;

  if (!url || !key) {
    throw createError({
      statusCode: 500,
      statusMessage:
        "Supabase não configurado. Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.",
    });
  }

  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
