import { createClient } from '@supabase/supabase-js'

const rawUrl = (process.env.SUPABASE_URL || '').trim()
const url = rawUrl.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '')
const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()

if (!url || !key) {
  console.warn('Supabase keys missing. Fill in backend/.env')
}

// Server-side client (service role key: never expose this to the frontend)
export const supabase = url && key ? createClient(url, key) : null
