import { supabase } from '../config/supabase.js'

// Admin privileges = members.role === 'Leader' (admin privileges).
export const NO_ACCESS_MESSAGE =
  'You do not have access to do this. Only members with admin privileges can.'

export function httpError(status, message) {
  const err = new Error(message)
  err.status = status
  return err
}

// Loads the assignment and its members, and finds the caller's membership.
export async function getMembership(user, assignmentId) {
  if (!assignmentId) throw httpError(400, 'Team room ID is required')

  const [{ data: assignment, error: asgErr }, { data: members, error: memErr }] = await Promise.all([
    supabase.from('assignments').select('*').eq('id', assignmentId).maybeSingle(),
    supabase.from('members').select('*').eq('assignment_id', assignmentId),
  ])
  if (asgErr) throw asgErr
  if (memErr) throw memErr
  if (!assignment) throw httpError(404, 'Team room not found')

  const email = String(user?.email || '').trim().toLowerCase()
  const memberList = members || []
  const me = memberList.find(
    (m) => (user?.id && m.user_id === user.id) || (email && m.email?.toLowerCase() === email),
  )
  if (!me) throw httpError(403, 'You do not have access to this team room')

  return { assignment, members: memberList, me, isAdmin: me.role === 'Leader' }
}

// IDs of every assignment the caller belongs to (matched by user id or invited email).
export async function getMyAssignmentIds(user) {
  const ids = new Set()
  const email = String(user?.email || '').trim().toLowerCase()

  if (user?.id) {
    const { data, error } = await supabase.from('members').select('assignment_id').eq('user_id', user.id)
    if (error) throw error
    for (const row of data || []) ids.add(row.assignment_id)
  }
  if (email) {
    const escaped = email.replace(/[\\%_]/g, (c) => `\\${c}`)
    const { data, error } = await supabase.from('members').select('assignment_id').ilike('email', escaped)
    if (error) throw error
    for (const row of data || []) ids.add(row.assignment_id)
  }
  return [...ids]
}

export function findMyMember(members, user) {
  const email = String(user?.email || '').trim().toLowerCase()
  return (members || []).find(
    (m) => (user?.id && m.user_id === user.id) || (email && m.email?.toLowerCase() === email),
  )
}

// Throws 403 unless the caller holds a crown in this assignment.
export async function assertAdmin(user, assignmentId) {
  const ctx = await getMembership(user, assignmentId)
  if (!ctx.isAdmin) throw httpError(403, NO_ACCESS_MESSAGE)
  return ctx
}
