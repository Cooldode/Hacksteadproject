// Live mode is offered only when Supabase settings are present at build time.
export const LIVE_CONFIGURED = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY)
