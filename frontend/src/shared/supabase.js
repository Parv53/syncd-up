import { createClient } from '@supabase/supabase-js'

const rawUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim()
const url = rawUrl.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '')
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim()

if (!url || !key) {
  console.warn('Supabase keys missing. Fill in frontend/.env')
}

// Browser client (anon key only). Used for auth and live chat (Realtime).
export const supabase = url && key ? createClient(url, key) : null
