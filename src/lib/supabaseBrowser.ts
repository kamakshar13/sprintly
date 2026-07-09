import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Browser-side Supabase client — uses the PUBLIC anon key.
// Only used for Realtime subscriptions, NEVER for reading/writing business data.

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseBrowser: SupabaseClient | null =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
        realtime: { params: { eventsPerSecond: 10 } },
      })
    : null;
