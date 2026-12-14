import { createClient } from '@supabase/supabase-js';

// The publishable key is meant to ship in the app. Row-level security in the
// database decides what each signed-in person can see or change.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://vusemfvqasrkmwucdhsf.supabase.co';
const key = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_ybAUqAsejCYlCyQ6g0I1FA_eOxUakMk';

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
