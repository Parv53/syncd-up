import { supabase } from '../config/supabase.js'
import { newId, readDb, writeDb } from '../config/localStore.js'
import {
  notifyTaskAssigned,
  notifyTaskDueSoonIfNeeded,
} from './notifications.service.js'

const VALID_STATUSES = new Set(['To do', 'In progress', 'Done'])

async function getAssignmentAccess(user, assignmentId) {
  if (!assignmentId) {
    const err = new Error('Team room ID is required')
    err.status = 400
    throw err
  }

  const userEmail = String(user?.email || '').trim().toLowerCase()
  const buildCallerNames = (member) => {
    const names = new Set()
    if (member?.name?.trim()) names.add(member.name.trim().toLowerCase())
    if (user?.user_metadata?.full_name?.trim()) {
      names.add(user.user_metadata.full_name.trim().toLowerCase())
    }
    return names
  }

  if (!supabase) {
    const db = readDb()
    const assignment = db.assignments.find((a) => a.id === assignmentId)
    if (!assignment) {
      const err = new Error('Team room not found')
      err.status = 404
      throw err
    }
    const members = db.members.filter((m) => m.assignment_id === assignmentId)
    const me = members.find(
      (m) =>
        (user?.id && m.user_id === user.id) ||
        (userEmail && m.email?.toLowerCase() === userEmail),
    )
    const isMember = assignment.created_by === user?.id || Boolean(me)
    if (!isMember) {
      const err = new Error('You do not have access to this team room')
      err.status = 403
      throw err
    }
    const isAdmin = assignment.created_by === user?.id || me?.role === 'Leader'
    return { assignment, members, me, isAdmin, callerNames: buildCallerNames(me) }
  }

  const [{ data: assignment, error: asgErr }, { data: members, error: memErr }] = await Promise.all([
    supabase.from('assignments').select('id, created_by').eq('id', assignmentId).maybeSingle(),
    supabase.from('members').select('user_id, email, name, role').eq('assignment_id', assignmentId),
  ])

  if (asgErr) throw asgErr
  if (memErr) throw memErr

  if (!assignment) {
    const err = new Error('Team room not found')
    err.status = 404
    throw err
  }

  const memberList = members || []
  const me = memberList.find(
    (m) =>
      (user?.id && m.user_id === user.id) ||
      (userEmail && m.email?.toLowerCase() === userEmail),
  )
  const isMember = assignment.created_by === user?.id || Boolean(me)

  if (!isMember) {
    const err = new Error('You do not have access to this team room')
    err.status = 403
    throw err
  }

  const isAdmin = assignment.created_by === user?.id || me?.role === 'Leader'
  return { assignment, members: memberList, me, isAdmin, callerNames: buildCallerNames(me) }
}

// Every task must belong to a group or a member ("Unassigned" is no longer allowed).
function assertHasAssignee(name) {
  const value = String(name || '').trim()
  if (!value || value.toLowerCase() === 'unassigned') {
    const err = new Error('Please choose who this task is assigned to.')
    err.status = 400
    throw err
  }
}

function isOwnTask(task, callerNames) {
  const assignee = String(task?.assignee_name || '').trim().toLowerCase()
  return Boolean(assignee && assignee !== 'unassigned' && callerNames.has(assignee))
}

export async function listByAssignment(user, assignmentId) {
  await getAssignmentAccess(user, assignmentId)

  if (!supabase) {
    const db = readDb()
    return db.tasks.filter((t) => t.assignment_id === assignmentId)
  }
  const { data, error } = await supabase
    .from('tasks')
    .select('*')
    .eq('assignment_id', assignmentId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return data || []
}

export async function createTask(user, { assignment_id, title, assignee_name, due_date, status }) {
  await getAssignmentAccess(user, assignment_id)

  if (!title?.trim()) {
    const err = new Error('Task title is required')
    err.status = 400
    throw err
  }

  assertHasAssignee(assignee_name)

  const chosenStatus = status && VALID_STATUSES.has(status) ? status : 'To do'

  if (!supabase) {
    const db = readDb()
    const task = {
      id: newId('task'),
      assignment_id,
      title: title.trim(),
      assignee_name: assignee_name?.trim() || 'Unassigned',
      status: chosenStatus,
      due_date: due_date || null,
      created_at: new Date().toISOString(),
    }
    db.tasks.push(task)
    writeDb(db)
    await notifyTaskAssigned({ task, assignerUser: user }).catch(console.error)
    await notifyTaskDueSoonIfNeeded({ task }).catch(console.error)
    return task
  }

  const { data, error } = await supabase
    .from('tasks')
    .insert({
      assignment_id,
      title: title.trim(),
      assignee_name: assignee_name?.trim() || 'Unassigned',
      status: chosenStatus,
      due_date: due_date || null,
    })
    .select()
    .single()
  if (error) throw error
  await notifyTaskAssigned({ task: data, assignerUser: user }).catch(console.error)
  await notifyTaskDueSoonIfNeeded({ task: data }).catch(console.error)
  return data
}

export async function updateTask(user, taskId, updates) {
  const payload = {}

  if (updates.title !== undefined) {
    if (!String(updates.title).trim()) {
      const err = new Error('Task title is required')
      err.status = 400
      throw err
    }
    payload.title = String(updates.title).trim()
  }

  if (updates.assignee_name !== undefined) {
    assertHasAssignee(updates.assignee_name)
    payload.assignee_name = String(updates.assignee_name).trim()
  }

  if (updates.status !== undefined) {
    if (!VALID_STATUSES.has(updates.status)) {
      const err = new Error('Invalid task status')
      err.status = 400
      throw err
    }
    payload.status = updates.status
  }

  if (updates.due_date !== undefined) {
    payload.due_date = updates.due_date || null
  }

  if (!supabase) {
    const db = readDb()
    const idx = db.tasks.findIndex((t) => t.id === taskId)
    if (idx === -1) {
      const err = new Error('Task not found')
      err.status = 404
      throw err
    }
    const previous = db.tasks[idx]
    const access = await getAssignmentAccess(user, previous.assignment_id)
    db.tasks[idx] = { ...previous, ...payload }
    writeDb(db)
    const updated = db.tasks[idx]

    if (
      updated.assignee_name !== previous.assignee_name &&
      updated.assignee_name &&
      updated.assignee_name !== 'Unassigned'
    ) {
      await notifyTaskAssigned({ task: updated, assignerUser: user }).catch(console.error)
    }

    const revertedFromDone = previous.status === 'Done' && updated.status !== 'Done'
    const dueDateChanged = updated.due_date !== previous.due_date
    if (revertedFromDone || dueDateChanged) {
      await notifyTaskDueSoonIfNeeded({ task: updated, force: true }).catch(console.error)
    } else if (updated.assignee_name !== previous.assignee_name) {
      await notifyTaskDueSoonIfNeeded({ task: updated }).catch(console.error)
    }

    return updated
  }

  const { data: existing, error: fetchErr } = await supabase
    .from('tasks')
    .select('*')
    .eq('id', taskId)
    .maybeSingle()

  if (fetchErr) throw fetchErr
  if (!existing) {
    const err = new Error('Task not found')
    err.status = 404
    throw err
  }

  const access = await getAssignmentAccess(user, existing.assignment_id)

  const { data, error } = await supabase
    .from('tasks')
    .update(payload)
    .eq('id', taskId)
    .select()
    .single()
  if (error) throw error

  if (
    data.assignee_name !== existing.assignee_name &&
    data.assignee_name &&
    data.assignee_name !== 'Unassigned'
  ) {
    await notifyTaskAssigned({ task: data, assignerUser: user }).catch(console.error)
  }

  const revertedFromDone = existing.status === 'Done' && data.status !== 'Done'
  const dueDateChanged = data.due_date !== existing.due_date
  if (revertedFromDone || dueDateChanged) {
    await notifyTaskDueSoonIfNeeded({ task: data, force: true }).catch(console.error)
  } else if (data.assignee_name !== existing.assignee_name) {
    await notifyTaskDueSoonIfNeeded({ task: data }).catch(console.error)
  }

  return data
}

export async function deleteTask(user, taskId) {
  if (!supabase) {
    const db = readDb()
    const existing = db.tasks.find((t) => t.id === taskId)
    if (!existing) {
      const err = new Error('Task not found')
      err.status = 404
      throw err
    }
    const access = await getAssignmentAccess(user, existing.assignment_id)
    db.tasks = db.tasks.filter((t) => t.id !== taskId)
    writeDb(db)
    return { ok: true }
  }

  const { data: existing, error: fetchErr } = await supabase
    .from('tasks')
    .select('id, assignment_id, assignee_name')
    .eq('id', taskId)
    .maybeSingle()

  if (fetchErr) throw fetchErr
  if (!existing) {
    const err = new Error('Task not found')
    err.status = 404
    throw err
  }

  const access = await getAssignmentAccess(user, existing.assignment_id)

  const { error } = await supabase.from('tasks').delete().eq('id', taskId)
  if (error) throw error
  return { ok: true }
}
