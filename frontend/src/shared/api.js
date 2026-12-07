import { supabase } from './supabase.js'

// Calls the Express backend and attaches the logged-in user's Supabase JWT.
export async function api(path, { method = 'GET', body } = {}) {
  const session = supabase ? (await supabase.auth.getSession()).data.session : null
  const token = session?.access_token
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData

  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
  })

  const rawText = await res.text()
  let data = {}
  try {
    data = rawText ? JSON.parse(rawText) : {}
  } catch {
    data = {}
  }

  if (!res.ok) {
    if (res.status >= 500 && !data.error) {
      throw new Error('Cannot reach backend server (http://localhost:5000). Run "npm run dev" from the project root.')
    }
    const failure = new Error(data.error || `Request failed (${res.status})`)
    failure.status = res.status
    failure.code = data.code
    throw failure
  }
  return data
}