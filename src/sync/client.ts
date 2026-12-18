// The ONLY place that creates a Supabase client. Imported only by live mode,
// which is loaded lazily, so the public demo link never loads supabase-js.

import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | null = null

export function supabase(): SupabaseClient {
  if (!client) {
    client = createClient(import.meta.env.VITE_SUPABASE_URL as string, import.meta.env.VITE_SUPABASE_ANON_KEY as string, {
      auth: { persistSession: true, autoRefreshToken: true },
    })
  }
  return client
}

/** Anonymous sign-in (enable it in Supabase Auth settings). No passwords, no emails. */
export async function ensureSignedIn(): Promise<string> {
  const sb = supabase()
  const { data } = await sb.auth.getSession()
  if (data.session) return data.session.user.id
  const { data: d, error } = await sb.auth.signInAnonymously()
  if (error || !d.user) throw error ?? new Error('Anonymous sign-in failed')
  return d.user.id
}
