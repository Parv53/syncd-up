import { supabase } from '../config/supabase.js'
import { newId, readDb, writeDb } from '../config/localStore.js'

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000

export function isDueWithin24Hours(dueDate, now = new Date()) {
  if (!dueDate) return false
  const target = new Date(`${dueDate}T23:59:59`)
  if (Number.isNaN(target.getTime())) return false
  const diffMs = target.getTime() - now.getTime()
  return diffMs > 0 && diffMs <= TWENTY_FOUR_HOURS_MS
}

async function resolveAssignmentContext(assignmentId) {
  if (!supabase) {
    const db = readDb()
    const assignment = db.assignments.find((a) => a.id === assignmentId)
    if (!assignment) return null
    const members = db.members.filter((m) => m.assignment_id === assignmentId)
    const users = db.users || []

    const resolveMemberUserId = (member) => {
      if (member?.user_id) return member.user_id
      const email = member?.email?.trim().toLowerCase()
      if (email) {
        const match = users.find((u) => u.email?.toLowerCase() === email)
        if (match) return match.id
      }
      return null
    }

    const leaderIds = new Set()
    const allIds = new Set()

    if (assignment.created_by) {
      leaderIds.add(assignment.created_by)
      allIds.add(assignment.created_by)
    }

    for (const m of members) {
      const uid = resolveMemberUserId(m)
      if (!uid) continue
      allIds.add(uid)
      if (m.role === 'Leader') leaderIds.add(uid)
    }

    return {
      assignment,
      members,
      leaderUserIds: [...leaderIds],
      allMemberUserIds: [...allIds],
      resolveUserIdByName: (name) => {
        const target = String(name || '').trim().toLowerCase()
        if (!target || target === 'unassigned') return null
        const member = members.find((m) => m.name?.trim().toLowerCase() === target)
        return member ? resolveMemberUserId(member) : null
      },
    }
  }

  const [{ data: assignment }, { data: members }] = await Promise.all([
    supabase.from('assignments').select('*').eq('id', assignmentId).maybeSingle(),
    supabase.from('members').select('*').eq('assignment_id', assignmentId),
  ])

  if (!assignment) return null
  const memberList = members || []

  const emailsToLookup = memberList
    .filter((m) => !m.user_id && m.email)
    .map((m) => m.email.trim().toLowerCase())

  let emailToUserId = new Map()
  if (emailsToLookup.length > 0) {
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, email')
      .in('email', emailsToLookup)
    for (const p of profiles || []) {
      if (p.email) emailToUserId.set(p.email.toLowerCase(), p.id)
    }
  }

  const resolveMemberUserId = (member) => {
    if (member?.user_id) return member.user_id
    const email = member?.email?.trim().toLowerCase()
    return email ? emailToUserId.get(email) || null : null
  }

  const leaderIds = new Set()
  const allIds = new Set()

  if (assignment.created_by) {
    leaderIds.add(assignment.created_by)
    allIds.add(assignment.created_by)
  }

  for (const m of memberList) {
    const uid = resolveMemberUserId(m)
    if (!uid) continue
    allIds.add(uid)
    if (m.role === 'Leader') leaderIds.add(uid)
  }

  return {
    assignment,
    members: memberList,
    leaderUserIds: [...leaderIds],
    allMemberUserIds: [...allIds],
    resolveUserIdByName: (name) => {
      const target = String(name || '').trim().toLowerCase()
      if (!target || target === 'unassigned') return null
      const member = memberList.find((m) => m.name?.trim().toLowerCase() === target)
      return member ? resolveMemberUserId(member) : null
    },
  }
}

export async function createNotifications(items, { deduplicate = false } = {}) {
  const validItems = (items || []).filter((item) => item?.user_id && item?.title && item?.message)
  if (validItems.length === 0) return []

  if (!supabase) {
    const db = readDb()
    const created = []
    for (const item of validItems) {
      if (
        deduplicate &&
        db.notifications.some(
          (n) =>
            n.user_id === item.user_id &&
            n.title === item.title &&
            n.message === item.message &&
            n.link === (item.link || null),
        )
      ) {
        continue
      }
      const entry = {
        id: newId('notif'),
        user_id: item.user_id,
        title: item.title,
        message: item.message,
        is_read: false,
        link: item.link || null,
        created_at: new Date().toISOString(),
      }
      db.notifications.push(entry)
      created.push(entry)
    }
    if (created.length > 0) writeDb(db)
    return created
  }

  let toInsert = validItems.map((item) => ({
    user_id: item.user_id,
    title: item.title,
    message: item.message,
    is_read: false,
    link: item.link || null,
  }))

  if (deduplicate) {
    const userIds = [...new Set(toInsert.map((i) => i.user_id))]
    const { data: existing } = await supabase
      .from('notifications')
      .select('user_id, title, message, link')
      .in('user_id', userIds)

    const existingSet = new Set(
      (existing || []).map((e) => `${e.user_id}|${e.title}|${e.message}|${e.link || ''}`),
    )
    toInsert = toInsert.filter(
      (i) => !existingSet.has(`${i.user_id}|${i.title}|${i.message}|${i.link || ''}`),
    )
  }

  if (toInsert.length === 0) return []

  const { data, error } = await supabase.from('notifications').insert(toInsert).select()
  if (error) throw error
  return data || []
}

export async function notifyTaskAssigned({ task, assignerUser }) {
  if (!task?.assignment_id) return
  if (!task.assignee_name || task.assignee_name === 'Unassigned') return

  const ctx = await resolveAssignmentContext(task.assignment_id)
  if (!ctx) return

  const assigneeUserId = ctx.resolveUserIdByName(task.assignee_name)
  if (!assigneeUserId) return

  // Skip notifying if someone assigns a task to themselves
  if (assignerUser?.id && assigneeUserId === assignerUser.id) return

  let assignerName = assignerUser?.user_metadata?.full_name || assignerUser?.email?.split('@')[0]
  if (!assignerName && supabase && assignerUser?.id) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name')
      .eq('id', assignerUser.id)
      .maybeSingle()
    assignerName = profile?.full_name
  }
  assignerName = assignerName || 'A teammate'

  await createNotifications([
    {
      user_id: assigneeUserId,
      title: 'Task assigned to you',
      message: `${assignerName} has assigned a task to you (${task.title})`,
      link: `/assignments/${task.assignment_id}?tab=tasks&task=${task.id}`,
    },
  ])
}

// Notification 2: tell the person a task is assigned to when it is due in less than 24 hours.
// Tasks with no specific person (unassigned, or assigned to a whole group) notify nobody.
export async function notifyTaskDueSoonIfNeeded({ task, force = false, now = new Date() }) {
  if (!task?.due_date || task.status === 'Done') return []
  if (!isDueWithin24Hours(task.due_date, now)) return []
  if (!task.assignee_name || task.assignee_name.trim().toLowerCase() === 'unassigned') return []

  const ctx = await resolveAssignmentContext(task.assignment_id)
  if (!ctx) return []

  const assigneeId = ctx.resolveUserIdByName(task.assignee_name)
  if (!assigneeId) return []

  return createNotifications(
    [
      {
        user_id: assigneeId,
        title: 'Task due within 24 hours',
        message: `Your task "${task.title}" in ${ctx.assignment.title} is due within 24 hours (${task.due_date}).`,
        link: `/assignments/${task.assignment_id}?tab=tasks&task=${task.id}`,
      },
    ],
    { deduplicate: !force },
  )
}

export async function notifyAssignmentDueSoonIfNeeded({ assignment, force = false, now = new Date() }) {
  if (!assignment?.due_date) return []
  if (assignment.status === 'Completed' || assignment.status === 'Submitted') return []
  if (!isDueWithin24Hours(assignment.due_date, now)) return []

  const ctx = await resolveAssignmentContext(assignment.id)
  if (!ctx || ctx.allMemberUserIds.length === 0) return []

  return createNotifications(
    ctx.allMemberUserIds.map((uid) => ({
      user_id: uid,
      title: 'Project due within 24 hours',
      message: `"${assignment.title}" is due in less than 24 hours (${assignment.due_date}).`,
      link: `/assignments/${assignment.id}`,
    })),
    { deduplicate: !force },
  )
}

// Crown holders (Leader) of the given assignments, as user ids. Only real Leaders count.
async function getLeaderUserIds(assignmentIds) {
  if (!supabase || !assignmentIds?.length) return new Set()
  const { data: leaders } = await supabase
    .from('members')
    .select('user_id, email')
    .in('assignment_id', assignmentIds)
    .eq('role', 'Leader')

  const ids = new Set()
  const emails = []
  for (const m of leaders || []) {
    if (m.user_id) ids.add(m.user_id)
    else if (m.email) emails.push(m.email.trim().toLowerCase())
  }
  if (emails.length > 0) {
    const { data: profiles } = await supabase.from('profiles').select('id, email').in('email', emails)
    for (const p of profiles || []) ids.add(p.id)
  }
  return ids
}

// Notification 4: tell the leaders someone left an assignment.
export async function notifyLeftAssignment({ assignment, leaverId, leaverName }) {
  const leaderIds = [...(await getLeaderUserIds([assignment.id]))].filter((id) => id !== leaverId)
  return createNotifications(
    leaderIds.map((uid) => ({
      user_id: uid,
      title: 'Member left team room',
      message: `${leaverName || 'A member'} left ${assignment.title}.`,
      link: `/assignments/${assignment.id}?tab=members`,
    })),
  )
}

// Notification 5: tell the leaders (of the rooms the person was in) someone left the subject.
export async function notifyLeftSubject({ subject, assignmentIds, leaverId, leaverName }) {
  const leaderIds = [...(await getLeaderUserIds(assignmentIds))].filter((id) => id !== leaverId)
  return createNotifications(
    leaderIds.map((uid) => ({
      user_id: uid,
      title: 'Member left folder',
      message: `${leaverName || 'A member'} left the folder ${subject.name}.`,
      link: `/assignments?subjectId=${subject.id}`,
    })),
  )
}

// Notification 6: tell the oldest-joined member they were promoted to admin when the sole admin left.
export async function notifyPromotedToAdmin({ assignment, newAdminUserId, leaverName }) {
  if (!newAdminUserId || !assignment?.id) return []
  return createNotifications([
    {
      user_id: newAdminUserId,
      title: 'You are now room admin',
      message: `${leaverName || 'The previous admin'} left ${assignment.title}, so you have been assigned admin privileges.`,
      link: `/assignments/${assignment.id}?tab=members`,
    },
  ])
}

export async function listForUser(userId) {
  if (!supabase) {
    const db = readDb()
    return db.notifications
      .filter((n) => n.user_id === userId)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
  }
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

export async function markRead(userId, notificationId) {
  if (!supabase) {
    const db = readDb()
    const item = db.notifications.find((n) => n.id === notificationId && n.user_id === userId)
    if (item) item.is_read = true
    writeDb(db)
    return item || { ok: true }
  }
  const { data, error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId)
    .eq('user_id', userId)
    .select()
    .maybeSingle()
  if (error) throw error
  return data || { ok: true }
}

export async function markAllRead(userId) {
  if (!supabase) {
    const db = readDb()
    db.notifications.forEach((n) => {
      if (n.user_id === userId) n.is_read = true
    })
    writeDb(db)
    return { ok: true }
  }
  const { error } = await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', userId)
    .eq('is_read', false)
  if (error) throw error
  return { ok: true }
}

export async function deleteOne(userId, notificationId) {
  if (!supabase) {
    const db = readDb()
    db.notifications = db.notifications.filter(
      (n) => !(n.id === notificationId && n.user_id === userId),
    )
    writeDb(db)
    return { ok: true }
  }
  const { error } = await supabase
    .from('notifications')
    .delete()
    .eq('id', notificationId)
    .eq('user_id', userId)
  if (error) throw error
  return { ok: true }
}

export async function deleteRead(userId) {
  if (!supabase) {
    const db = readDb()
    db.notifications = db.notifications.filter((n) => !(n.user_id === userId && n.is_read))
    writeDb(db)
    return { ok: true }
  }
  const { error } = await supabase
    .from('notifications')
    .delete()
    .eq('user_id', userId)
    .eq('is_read', true)
  if (error) throw error
  return { ok: true }
}