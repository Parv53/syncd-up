import { supabase } from '../config/supabase.js'

// Protects a route: expects header "Authorization: Bearer <access_token>"
export async function requireAuth(req, res, next) {
  if (!supabase) {
    return res.status(500).json({ error: 'Authentication service is not configured.' })
  }

  const token = req.headers.authorization?.replace('Bearer ', '').trim()
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' })
  }

  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data?.user) {
    return res.status(401).json({ error: 'Invalid or expired session' })
  }

  if (!data.user.email_confirmed_at) {
    return res.status(403).json({ error: 'Please verify your email address before continuing.' })
  }

  req.user = data.user
  next()
}
