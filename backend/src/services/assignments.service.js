import { supabase } from '../config/supabase.js'
import { newId, readDb, writeDb } from '../config/localStore.js'
import { findMyMember, getMyAssignmentIds, getMembership, httpError } from './access.js'
import {
  notifyAssignmentDueSoonIfNeeded,
  notifyLeftAssignment,
  notifyLeftSubject,
  notifyPromotedToAdmin,
} from './notifications.service.js'

const COLORS = ['coral', 'blue', 'violet', 'green']

function formatDueLabel(dueDate, status) {
  if (!dueDate) return status === 'Completed' ? 'Submitted' : 'No due date'
  const date = new Date(dueDate + 'T00:00:00')
  if (Number.isNaN(date.getTime())) return dueDate
  const short = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return status === 'Completed' ? `Submitted ${short}` : `Due ${short}`
}

function toInitials(name) {
  const parts = String(name || 'User').trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export async function listSubjects(user) {
  const userId = user?.id
  if (!supabase) {
    const db = readDb()
    return db.subjects.map((subject) => {
      const subjectAssignments = db.assignments.filter((a) => a.subject_id === subject.id)
      const dueSoon = subjectAssignments.filter((a) => a.status !== 'Completed').length
      return {
        ...subject,
        assignments_count: subjectAssignments.length,
        dueSoon,
      }
    })
  }

  // A user only sees subjects they created, or that contain a room they belong to.
  const myAssignmentIds = await getMyAssignmentIds(user)
  let myAssignments = []
  if (myAssignmentIds.length > 0) {
    const { data, error: asgErr } = await supabase
      .from('assignments')
      .select('id, status, subject_id')
      .in('id', myAssignmentIds)
    if (asgErr) throw asgErr
    myAssignments = data || []
  }

  const subjectIds = [...new Set(myAssignments.map((a) => a.subject_id).filter(Boolean))]
  const orParts = [`owner_id.eq.${userId}`]
  if (subjectIds.length > 0) orParts.push(`id.in.(${subjectIds.join(',')})`)

  const { data: subjects, error } = await supabase
    .from('subjects')
    .select('*')
    .or(orParts.join(','))
    .order('created_at', { ascending: true })
  if (error) throw error

  return (subjects || []).map((s) => {
    const mine = myAssignments.filter((a) => a.subject_id === s.id)
    return {
      ...s,
      assignments_count: mine.length,
      dueSoon: mine.filter((a) => a.status !== 'Completed').length,
    }
  })
}

export async function createSubject(userId, { name, code }) {
  if (!name?.trim()) {
    const err = new Error('Folder name is required')
    err.status = 400
    throw err
  }

  if (!supabase) {
    const db = readDb()
    const subject = {
      id: newId('subj'),
      owner_id: userId,
      name: name.trim(),
      code: code?.trim() || '',
      color: COLORS[db.subjects.length % COLORS.length],
      created_at: new Date().toISOString(),
    }
    db.subjects.push(subject)
    writeDb(db)
    return { ...subject, assignments_count: 0, dueSoon: 0 }
  }

  const { data, error } = await supabase
    .from('subjects')
    .insert({
      owner_id: userId,
      name: name.trim(),
      code: code?.trim() || '',
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    })
    .select()
    .single()
  if (error) throw error
  return { ...data, assignments_count: 0, dueSoon: 0 }
}

export async function listAssignments(user, { subjectId } = {}) {
  const userId = user?.id
  if (!supabase) {
    const db = readDb()
    let items = db.assignments
    if (subjectId) {
      items = items.filter((a) => a.subject_id === subjectId)
    }
    return items.map((assignment) => {
      const members = db.members.filter((m) => m.assignment_id === assignment.id)
      const myMember = members.find((m) => m.user_id === userId)
      const subject = db.subjects.find((s) => s.id === assignment.subject_id)
      const tasks = db.tasks.filter((t) => t.assignment_id === assignment.id)
      return {
        ...assignment,
        due: assignment.due_label || formatDueLabel(assignment.due_date, assignment.status),
        subject_name: subject?.name || '',
        subject_code: subject?.code || '',
        role: myMember?.role || 'Member',
        members,
        members_count: members.length || 1,
        tasks_total: tasks.length,
        tasks_done: tasks.filter((t) => t.status === 'Done').length,
      }
    })
  }

  // Only rooms the caller is a member of.
  const myAssignmentIds = await getMyAssignmentIds(user)
  if (myAssignmentIds.length === 0) return []

  let query = supabase
    .from('assignments')
    .select('*, subjects(name, code), members(*), tasks(id, status)')
    .in('id', myAssignmentIds)
    .order('created_at', { ascending: true })
  if (subjectId) query = query.eq('subject_id', subjectId)

  const { data, error } = await query
  if (error) throw error
  return (data || []).map((a) => {
    const myMember = findMyMember(a.members, user)
    return {
      ...a,
      due: a.due_label || formatDueLabel(a.due_date, a.status),
      subject_name: a.subjects?.name || '',
      subject_code: a.subjects?.code || '',
      role: myMember?.role || 'Member',
      members_count: a.members?.length || 1,
      tasks_total: a.tasks?.length || 0,
      tasks_done: (a.tasks || []).filter((t) => t.status === 'Done').length,
    }
  })
}

export async function getAssignmentById(userOrId, assignmentId) {
  const user = typeof userOrId === 'object' && userOrId ? userOrId : { id: userOrId }
  const userId = user.id
  if (!supabase) {
    const db = readDb()
    const assignment = db.assignments.find((a) => a.id === assignmentId)
    if (!assignment) {
      const err = new Error('Team room not found')
      err.status = 404
      throw err
    }
    const subject = db.subjects.find((s) => s.id === assignment.subject_id)
    const members = db.members.filter((m) => m.assignment_id === assignment.id)
    const myMember = members.find((m) => m.user_id === userId)
    return {
      ...assignment,
      due: assignment.due_label || formatDueLabel(assignment.due_date, assignment.status),
      subject_name: subject?.name || '',
      subject_code: subject?.code || '',
      role: myMember?.role || 'Member',
      members,
    }
  }

  const { data, error } = await supabase
    .from('assignments')
    .select('*, subjects(name, code), members(*)')
    .eq('id', assignmentId)
    .single()
  if (error || !data) {
    const err = new Error('Team room not found')
    err.status = 404
    throw err
  }
  const myMember = findMyMember(data.members, user)
  return {
    ...data,
    due: data.due_label || formatDueLabel(data.due_date, data.status),
    subject_name: data.subjects?.name || '',
    subject_code: data.subjects?.code || '',
    role: myMember?.role || 'Member',
  }
}

export async function createAssignment(user, { subject_id, title, description, due_date, status }) {
  if (!title?.trim()) {
    const err = new Error('Team room title is required')
    err.status = 400
    throw err
  }

  const chosenStatus = status || 'In progress'
  const dueLabel = formatDueLabel(due_date, chosenStatus)
  const fullName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Student'

  if (!supabase) {
    const db = readDb()
    const assignmentId = newId('asg')
    const assignment = {
      id: assignmentId,
      subject_id: subject_id || db.subjects[0]?.id,
      title: title.trim(),
      description: description?.trim() || '',
      due_date: due_date || null,
      due_label: dueLabel,
      status: chosenStatus,
      created_by: user.id,
      created_at: new Date().toISOString(),
    }
    db.assignments.push(assignment)
    db.members.push({
      id: newId('mem'),
      assignment_id: assignmentId,
      user_id: user.id,
      name: fullName,
      email: user.email,
      initials: toInitials(fullName),
      role: 'Leader',
    })
    db.submodules.push({
      id: newId('sub'),
      assignment_id: assignmentId,
      name: 'Main Chatroom',
      description: 'Main discussion room for all members',
      created_at: new Date().toISOString(),
    })
    writeDb(db)
    await notifyAssignmentDueSoonIfNeeded({ assignment }).catch(console.error)
    return getAssignmentById(user, assignmentId)
  }

  const { data, error } = await supabase
    .from('assignments')
    .insert({
      subject_id,
      title: title.trim(),
      description: description?.trim() || '',
      due_date: due_date || null,
      due_label: dueLabel,
      status: chosenStatus,
      created_by: user.id,
    })
    .select()
    .single()
  if (error) throw error

  await supabase.from('members').insert({
    assignment_id: data.id,
    user_id: user.id,
    name: fullName,
    email: user.email,
    initials: toInitials(fullName),
    role: 'Leader',
  })

  await supabase.from('submodules').insert({
    assignment_id: data.id,
    name: 'Main Chatroom',
    description: 'Main discussion room for all members',
    created_by: user.id,
  })

  await notifyAssignmentDueSoonIfNeeded({ assignment: data }).catch(console.error)

  return getAssignmentById(user, data.id)
}

export async function updateAssignment(userOrId, assignmentId, updates) {
  if (updates.title !== undefined && !String(updates.title || '').trim()) {
    throw httpError(400, 'Team room title is required')
  }

  if (!supabase) {
    const db = readDb()
    const idx = db.assignments.findIndex((a) => a.id === assignmentId)
    if (idx === -1) {
      const err = new Error('Team room not found')
      err.status = 404
      throw err
    }
    const current = db.assignments[idx]
    const nextStatus = updates.status || current.status
    const nextDueDate = updates.due_date !== undefined ? updates.due_date || null : current.due_date
    if (nextDueDate && nextDueDate !== current.due_date) {
      const todayIso = new Date().toISOString().slice(0, 10)
      if (nextDueDate < todayIso) {
        throw httpError(400, 'Due date cannot be in the past.')
      }
    }
    db.assignments[idx] = {
      ...current,
      title: updates.title !== undefined ? updates.title.trim() : current.title,
      status: nextStatus,
      due_date: nextDueDate,
      due_label: formatDueLabel(nextDueDate, nextStatus),
    }
    writeDb(db)
    const updated = db.assignments[idx]
    const wasDone = current.status === 'Completed' || current.status === 'Submitted'
    const isNowActive = updated.status !== 'Completed' && updated.status !== 'Submitted'
    if (updated.due_date !== current.due_date || (wasDone && isNowActive)) {
      await notifyAssignmentDueSoonIfNeeded({ assignment: updated, force: true }).catch(console.error)
    }
    return getAssignmentById(userOrId, assignmentId)
  }

  const { data: previous } = await supabase
    .from('assignments')
    .select('status, due_date')
    .eq('id', assignmentId)
    .maybeSingle()

  if (updates.due_date !== undefined && updates.due_date) {
    const todayIso = new Date().toISOString().slice(0, 10)
    if (updates.due_date < todayIso && updates.due_date !== previous?.due_date) {
      throw httpError(400, 'Due date cannot be in the past.')
    }
  }

  const nextStatus = updates.status !== undefined ? updates.status : previous?.status || 'In progress'
  const nextDueDate = updates.due_date !== undefined ? updates.due_date || null : previous?.due_date || null

  const payload = {}
  if (updates.title !== undefined) payload.title = updates.title.trim()
  if (updates.status !== undefined) payload.status = updates.status
  if (updates.due_date !== undefined) payload.due_date = nextDueDate
  if (updates.status !== undefined || updates.due_date !== undefined) {
    payload.due_label = formatDueLabel(nextDueDate, nextStatus)
  }

  const { data: updated, error } = await supabase
    .from('assignments')
    .update(payload)
    .eq('id', assignmentId)
    .select()
    .single()
  if (error) throw error

  if (updated) {
    const wasDone = previous?.status === 'Completed' || previous?.status === 'Submitted'
    const isNowActive = updated.status !== 'Completed' && updated.status !== 'Submitted'
    if (updated.due_date !== previous?.due_date || (wasDone && isNowActive)) {
      await notifyAssignmentDueSoonIfNeeded({ assignment: updated, force: true }).catch(console.error)
    }
  }

  return getAssignmentById(userOrId, assignmentId)
}

export async function deleteAssignment(userId, assignmentId) {
  if (!supabase) {
    const db = readDb()
    const exists = db.assignments.some((a) => a.id === assignmentId)
    if (!exists) {
      const err = new Error('Team room not found')
      err.status = 404
      throw err
    }
    const subIds = new Set(
      db.submodules.filter((s) => s.assignment_id === assignmentId).map((s) => s.id),
    )
    db.assignments = db.assignments.filter((a) => a.id !== assignmentId)
    db.members = db.members.filter((m) => m.assignment_id !== assignmentId)
    db.tasks = db.tasks.filter((t) => t.assignment_id !== assignmentId)
    db.submission_requirements = db.submission_requirements.filter(
      (r) => r.assignment_id !== assignmentId,
    )
    db.submodules = db.submodules.filter((s) => s.assignment_id !== assignmentId)
    db.messages = db.messages.filter((m) => !subIds.has(m.submodule_id))
    writeDb(db)
    return { ok: true }
  }

  const { error } = await supabase.from('assignments').delete().eq('id', assignmentId)
  if (error) throw error
  return { ok: true }
}

export async function inviteMember(user, assignmentId, { name, email, role }) {
  if (!name?.trim() && !email?.trim()) {
    const err = new Error('Member name or email is required')
    err.status = 400
    throw err
  }
  const displayName = name?.trim() || email.split('@')[0]
  const memberRole = role === 'Leader' ? 'Leader' : 'Member'

  if (!supabase) {
    const db = readDb()
    const exists = db.members.find(
      (m) => m.assignment_id === assignmentId && email && m.email?.toLowerCase() === email.trim().toLowerCase(),
    )
    if (exists) {
      const err = new Error('Member already in this team room')
      err.status = 409
      throw err
    }
    const member = {
      id: newId('mem'),
      assignment_id: assignmentId,
      user_id: null,
      name: displayName,
      email: email?.trim() || `${displayName.toLowerCase().replace(/\s+/g, '.')}@university.edu`,
      initials: toInitials(displayName),
      role: memberRole,
    }
    db.members.push(member)
    writeDb(db)
    return member
  }

  const { data, error } = await supabase
    .from('members')
    .insert({
      assignment_id: assignmentId,
      name: displayName,
      email: email?.trim() || null,
      initials: toInitials(displayName),
      role: memberRole,
    })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function joinAssignment(user, assignmentId) {
  const fullName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Student'
  const userEmail = user.email?.trim().toLowerCase() || ''

  if (!supabase) {
    const db = readDb()
    const assignment = db.assignments.find((a) => a.id === assignmentId)
    if (!assignment) {
      const err = new Error('Team room not found')
      err.status = 404
      throw err
    }
    const exists = db.members.find(
      (m) =>
        m.assignment_id === assignmentId &&
        (m.user_id === user.id || (userEmail && m.email?.toLowerCase() === userEmail)),
    )
    if (exists) {
      if (!exists.user_id) {
        exists.user_id = user.id
        writeDb(db)
      }
      return { assignment: await getAssignmentById(user, assignmentId), alreadyMember: true }
    }
    db.members.push({
      id: newId('mem'),
      assignment_id: assignmentId,
      user_id: user.id,
      name: fullName,
      email: user.email || '',
      initials: toInitials(fullName),
      role: 'Member',
    })
    writeDb(db)
    await notifyAssignmentDueSoonIfNeeded({ assignment }).catch(console.error)
    return { assignment: await getAssignmentById(user, assignmentId), alreadyMember: false }
  }

  const assignment = await getAssignmentById(user, assignmentId)
  const exists = (assignment.members || []).find(
    (m) => m.user_id === user.id || (userEmail && m.email?.toLowerCase() === userEmail),
  )
  if (exists) {
    if (!exists.user_id) {
      await supabase.from('members').update({ user_id: user.id }).eq('id', exists.id)
      return { assignment: await getAssignmentById(user, assignmentId), alreadyMember: true }
    }
    return { assignment, alreadyMember: true }
  }

  const { error } = await supabase.from('members').insert({
    assignment_id: assignmentId,
    user_id: user.id,
    name: fullName,
    email: user.email || null,
    initials: toInitials(fullName),
    role: 'Member',
  })
  if (error) throw error
  await notifyAssignmentDueSoonIfNeeded({ assignment }).catch(console.error)

  return { assignment: await getAssignmentById(user, assignmentId), alreadyMember: false }
}

// ---------------------------------------------------------------------------
// Leaving an assignment / a subject
// ---------------------------------------------------------------------------

function sameName(a, b) {
  return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase()
}

function displayNameOf(user, fallback) {
  return user.user_metadata?.full_name || fallback || user.email?.split('@')[0] || 'A member'
}

function memberJoinTimestamp(member) {
  const raw = member?.joined_at || member?.created_at
  if (!raw) return Number.MAX_SAFE_INTEGER
  const ts = new Date(raw).getTime()
  return Number.isNaN(ts) ? Number.MAX_SAFE_INTEGER : ts
}

// Picks the oldest-joined active member (skipping invited users who have not joined yet).
function pickOldestJoinedMember(members, excludeMemberId) {
  const candidates = (members || []).filter(
    (m) => m.id !== excludeMemberId && Boolean(m.user_id),
  )
  if (candidates.length === 0) return null

  return [...candidates].sort((a, b) => {
    const ta = memberJoinTimestamp(a)
    const tb = memberJoinTimestamp(b)
    if (ta !== tb) return ta - tb
    return String(a.id).localeCompare(String(b.id))
  })[0]
}

// Removes the member row and sets their tasks to "Unassigned" until a leader reassigns them.
async function removeMemberFromAssignment(assignmentId, me) {
  const { error } = await supabase.from('members').delete().eq('id', me.id)
  if (error) throw error

  const { data: tasks, error: taskErr } = await supabase
    .from('tasks')
    .select('id, assignee_name')
    .eq('assignment_id', assignmentId)
  if (taskErr) throw taskErr
  const ids = (tasks || []).filter((t) => sameName(t.assignee_name, me.name)).map((t) => t.id)
  if (ids.length > 0) {
    const { error: updErr } = await supabase
      .from('tasks')
      .update({ assignee_name: 'Unassigned' })
      .in('id', ids)
    if (updErr) throw updErr
  }
}

// Executes the leave rules for a single assignment room.
// Returns { deleted: boolean, remainingJoinedMembers: Array }.
async function executeLeaveForRoom({ user, assignment, members, me, notifyIndividual = true }) {
  const leaverName = displayNameOf(user, me.name)
  const otherJoinedMembers = (members || []).filter(
    (m) => m.id !== me.id && Boolean(m.user_id),
  )
  const otherJoinedAdmins = otherJoinedMembers.filter((m) => m.role === 'Leader')

  // Case 1: Admin with no other joined members -> delete the room.
  if (me.role === 'Leader' && otherJoinedMembers.length === 0) {
    await deleteAssignment(user.id, assignment.id)
    return { deleted: true, remainingJoinedMembers: [] }
  }

  // Case 2: Sole admin with other joined members -> promote oldest-joined member, notify them, then leave.
  if (me.role === 'Leader' && otherJoinedAdmins.length === 0) {
    const nextAdmin = pickOldestJoinedMember(members, me.id)
    if (nextAdmin) {
      const { error: promoteErr } = await supabase
        .from('members')
        .update({ role: 'Leader' })
        .eq('id', nextAdmin.id)
      if (promoteErr) throw promoteErr

      await removeMemberFromAssignment(assignment.id, me)

      await notifyPromotedToAdmin({
        assignment,
        newAdminUserId: nextAdmin.user_id,
        leaverName,
      }).catch(console.error)

      return {
        deleted: false,
        remainingJoinedMembers: otherJoinedMembers.map((m) =>
          m.id === nextAdmin.id ? { ...m, role: 'Leader' } : m,
        ),
      }
    }
  }

  // Case 3 & 4: Admin with another admin present, OR regular member -> simply leave.
  await removeMemberFromAssignment(assignment.id, me)

  if (notifyIndividual) {
    await notifyLeftAssignment({
      assignment,
      leaverId: user.id,
      leaverName,
    }).catch(console.error)
  }

  return { deleted: false, remainingJoinedMembers: otherJoinedMembers }
}

export async function leaveAssignment(user, assignmentId) {
  const { assignment, members, me } = await getMembership(user, assignmentId)
  const { deleted } = await executeLeaveForRoom({
    user,
    assignment,
    members,
    me,
    notifyIndividual: true,
  })
  return { ok: true, deleted, subject_id: assignment.subject_id }
}

export async function leaveSubject(user, subjectId) {
  const { data: subject, error: subjErr } = await supabase
    .from('subjects')
    .select('*')
    .eq('id', subjectId)
    .maybeSingle()
  if (subjErr) throw subjErr
  if (!subject) throw httpError(404, 'Folder not found')

  const myIds = new Set(await getMyAssignmentIds(user))
  const { data: assignmentRows, error: asgErr } = await supabase
    .from('assignments')
    .select('id, title, subject_id')
    .eq('subject_id', subjectId)
  if (asgErr) throw asgErr
  const allAssignments = assignmentRows || []
  const mine = allAssignments.filter((a) => myIds.has(a.id))
  const isOwner = subject.owner_id === user.id

  if (mine.length === 0 && !isOwner) throw httpError(404, 'You are not part of this folder')

  const { data: memberRows, error: memErr } = allAssignments.length
    ? await supabase.from('members').select('*').in('assignment_id', allAssignments.map((a) => a.id))
    : { data: [], error: null }
  if (memErr) throw memErr
  const membersOf = (assignmentId) => (memberRows || []).filter((m) => m.assignment_id === assignmentId)

  const deletedAssignmentIds = new Set()
  const survivingAssignmentIds = []
  const allRemainingJoined = []
  let leaverName = displayNameOf(user)

  for (const assignment of mine) {
    const members = membersOf(assignment.id)
    const me = findMyMember(members, user)
    if (!me) continue
    if (!user.user_metadata?.full_name && me.name) leaverName = me.name

    const { deleted, remainingJoinedMembers } = await executeLeaveForRoom({
      user,
      assignment,
      members,
      me,
      notifyIndividual: false,
    })

    if (deleted) {
      deletedAssignmentIds.add(assignment.id)
    } else {
      survivingAssignmentIds.push(assignment.id)
      allRemainingJoined.push(...remainingJoinedMembers)
    }
  }

  if (survivingAssignmentIds.length > 0) {
    await notifyLeftSubject({
      subject,
      assignmentIds: survivingAssignmentIds,
      leaverId: user.id,
      leaverName,
    }).catch(console.error)
  }

  // The leaver must not keep seeing the subject through ownership.
  if (isOwner) {
    const remainingAssignments = allAssignments.filter((a) => !deletedAssignmentIds.has(a.id))
    if (remainingAssignments.length === 0) {
      await supabase.from('subjects').delete().eq('id', subjectId)
    } else {
      const otherMembersInSubject = (memberRows || []).filter(
        (m) => !deletedAssignmentIds.has(m.assignment_id) && m.user_id && m.user_id !== user.id,
      )
      const pool = allRemainingJoined.length > 0 ? allRemainingJoined : otherMembersInSubject
      const nextOwner =
        pool.find((m) => m.role === 'Leader' && m.user_id) ||
        pool.find((m) => m.user_id) ||
        null
      const { error } = await supabase
        .from('subjects')
        .update({ owner_id: nextOwner?.user_id || null })
        .eq('id', subjectId)
      if (error) throw error
    }
  }

  return { ok: true }
}