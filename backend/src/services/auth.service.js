import { supabase } from '../config/supabase.js'

function toInitials(name) {
  const parts = String(name || 'User').trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function ensureSupabase() {
  if (!supabase) {
    const err = new Error('Supabase is not configured on the server')
    err.status = 500
    throw err
  }
}

export async function checkAvailability({ email, matric_number }) {
  ensureSupabase()

  const normalizedEmail = String(email || '').trim().toLowerCase()
  const normalizedMatric = String(matric_number || '').trim().toUpperCase()

  if (!normalizedEmail || !normalizedMatric) {
    const err = new Error('Email and matric number are required')
    err.status = 400
    throw err
  }

  const { data: matricMatch, error: matricErr } = await supabase
    .from('profiles')
    .select('id, email')
    .ilike('matric_number', normalizedMatric)
    .maybeSingle()

  if (matricErr) throw matricErr

  if (matricMatch && matricMatch.email?.toLowerCase() !== normalizedEmail) {
    const err = new Error('This matric number is already registered to another account.')
    err.status = 409
    throw err
  }

  const { data: emailMatch, error: emailErr } = await supabase
    .from('profiles')
    .select('id')
    .ilike('email', normalizedEmail)
    .maybeSingle()

  if (emailErr) throw emailErr

  if (emailMatch) {
    const { data: authUser } = await supabase.auth.admin.getUserById(emailMatch.id)
    if (authUser?.user?.email_confirmed_at) {
      const err = new Error('An account with this email already exists. Please sign in.')
      err.status = 409
      throw err
    }
  }

  return { available: true }
}

export async function login({ email, password }) {
  ensureSupabase()
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    const err = new Error(error.message)
    err.status = 401
    throw err
  }
  return { user: data.user, token: data.session?.access_token }
}

export async function register({ full_name, matric_number, email, password }) {
  ensureSupabase()

  const trimmedName = String(full_name || '').trim()
  const normalizedMatric = String(matric_number || '').trim().toUpperCase()
  const normalizedEmail = String(email || '').trim().toLowerCase()

  if (!trimmedName || !normalizedMatric || !normalizedEmail || !password) {
    const err = new Error('Full name, matric number, email, and password are required')
    err.status = 400
    throw err
  }
  if (String(password).length < 8) {
    const err = new Error('Password must be at least 8 characters long')
    err.status = 400
    throw err
  }

  await checkAvailability({ email: normalizedEmail, matric_number: normalizedMatric })

  const { data, error } = await supabase.auth.signUp({
    email: normalizedEmail,
    password,
    options: {
      data: {
        full_name: trimmedName,
        matric_number: normalizedMatric,
      },
    },
  })
  if (error) {
    const err = new Error(error.message)
    err.status = 400
    throw err
  }
  return { user: data.user, token: data.session?.access_token }
}

export async function getProfile(user) {
  ensureSupabase()

  const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle()
  if (error) throw error

  if (data) return data

  const fallbackName =
    user.user_metadata?.full_name || user.email?.split('@')[0] || 'Student'
  const fallbackMatric = user.user_metadata?.matric_number
    ? String(user.user_metadata.matric_number).trim().toUpperCase()
    : null

  const newProfile = {
    id: user.id,
    email: String(user.email || '').toLowerCase(),
    full_name: fallbackName,
    matric_number: fallbackMatric,
    major: user.user_metadata?.major || '',
    role_label: user.user_metadata?.role_label || 'Student',
    avatar_initials: toInitials(fallbackName),
  }

  const { data: created, error: insertError } = await supabase
    .from('profiles')
    .upsert(newProfile, { onConflict: 'id' })
    .select()
    .single()

  if (insertError) throw insertError
  return created
}

export async function updateProfile(user, updates) {
  ensureSupabase()

  const payload = {}

  if (updates.full_name !== undefined) {
    const trimmed = String(updates.full_name).trim()
    if (!trimmed) {
      const err = new Error('Full name is required')
      err.status = 400
      throw err
    }
    payload.full_name = trimmed
    payload.avatar_initials = toInitials(trimmed)
  }

  if (updates.matric_number !== undefined) {
    const normalizedMatric = String(updates.matric_number).trim().toUpperCase()
    if (!normalizedMatric) {
      const err = new Error('Matric number is required')
      err.status = 400
      throw err
    }
    const { data: existing, error: checkErr } = await supabase
      .from('profiles')
      .select('id')
      .ilike('matric_number', normalizedMatric)
      .neq('id', user.id)
      .maybeSingle()
    if (checkErr) throw checkErr
    if (existing) {
      const err = new Error('This matric number is already used by another account.')
      err.status = 409
      throw err
    }
    payload.matric_number = normalizedMatric
  }

  if (updates.major !== undefined) {
    payload.major = String(updates.major).trim()
  }

  if (updates.role_label !== undefined) {
    payload.role_label = String(updates.role_label).trim() || 'Student'
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(payload)
    .eq('id', user.id)
    .select()
    .single()

  if (error) throw error
  return data
}
