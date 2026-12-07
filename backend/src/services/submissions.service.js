import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { supabase } from '../config/supabase.js'
import { newId, readDb, writeDb } from '../config/localStore.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const UPLOADS_DIR = path.resolve(__dirname, '../../uploads')

function parseAllowedExtensions(fileType) {
  if (!fileType || !fileType.trim()) return []
  const normalized = fileType.trim().toLowerCase()
  if (normalized === 'any' || normalized === 'all' || normalized === '*') return []
  return normalized
    .split(/[,/|;]+/)
    .map((part) => part.trim().replace(/^\.+/, ''))
    .filter((part) => /^[a-z0-9]{1,10}$/.test(part))
    .map((ext) => `.${ext}`)
}

function removeUploadedFileByUrl(fileUrl) {
  if (!fileUrl || !fileUrl.startsWith('/api/uploads/')) return
  const filename = path.basename(fileUrl)
  const fullPath = path.join(UPLOADS_DIR, filename)
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath)
  }
}

function assertLeaderLocal(db, user, assignmentId) {
  const userEmail = user?.email?.trim().toLowerCase() || ''
  const member = db.members.find(
    (m) =>
      m.assignment_id === assignmentId &&
      (m.user_id === user?.id || (userEmail && m.email?.toLowerCase() === userEmail)),
  )
  if (!member || member.role !== 'Leader') {
    const err = new Error('Only the group leader can modify submission requirements.')
    err.status = 403
    throw err
  }
}

async function assertLeaderSupabase(user, assignmentId) {
  const { data: members, error } = await supabase
    .from('members')
    .select('user_id, email, role')
    .eq('assignment_id', assignmentId)

  if (error) throw error

  const userEmail = user?.email?.trim().toLowerCase() || ''
  const member = (members || []).find(
    (m) => m.user_id === user?.id || (userEmail && m.email?.toLowerCase() === userEmail),
  )

  if (!member || member.role !== 'Leader') {
    const err = new Error('Only the group leader can modify submission requirements.')
    err.status = 403
    throw err
  }
}

export async function listByAssignment(assignmentId) {
  if (!supabase) {
    const db = readDb()
    return db.submission_requirements.filter((r) => r.assignment_id === assignmentId)
  }
  const { data, error } = await supabase
    .from('submission_requirements')
    .select('*')
    .eq('assignment_id', assignmentId)
    .order('updated_at', { ascending: true })
  if (error) throw error
  return data || []
}

export async function createRequirement(user, { assignment_id, title, file_type }) {
  if (!title?.trim()) {
    const err = new Error('Requirement title is required')
    err.status = 400
    throw err
  }
  const cleanFileType = file_type?.trim() || ''

  if (!supabase) {
    const db = readDb()
    assertLeaderLocal(db, user, assignment_id)
    const item = {
      id: newId('req'),
      assignment_id,
      title: title.trim(),
      file_type: cleanFileType,
      is_completed: false,
      file_name: null,
      file_url: null,
      mime_type: null,
      file_size: null,
    }
    db.submission_requirements.push(item)
    writeDb(db)
    return item
  }

  await assertLeaderSupabase(user, assignment_id)

  const { data, error } = await supabase
    .from('submission_requirements')
    .insert({
      assignment_id,
      title: title.trim(),
      file_type: cleanFileType,
      is_completed: false,
    })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function updateRequirement(user, reqId, updates) {
  const payload = { ...updates }
  if (payload.title !== undefined) {
    const trimmed = String(payload.title).trim()
    if (!trimmed) {
      const err = new Error('Requirement title is required')
      err.status = 400
      throw err
    }
    payload.title = trimmed
  }

  if (!supabase) {
    const db = readDb()
    const idx = db.submission_requirements.findIndex((r) => r.id === reqId)
    if (idx === -1) {
      const err = new Error('Submission requirement not found')
      err.status = 404
      throw err
    }
    assertLeaderLocal(db, user, db.submission_requirements[idx].assignment_id)
    db.submission_requirements[idx] = { ...db.submission_requirements[idx], ...payload }
    writeDb(db)
    return db.submission_requirements[idx]
  }

  const { data: current, error: fetchError } = await supabase
    .from('submission_requirements')
    .select('id, assignment_id')
    .eq('id', reqId)
    .single()

  if (fetchError || !current) {
    const err = new Error('Submission requirement not found')
    err.status = 404
    throw err
  }

  await assertLeaderSupabase(user, current.assignment_id)

  const { data, error } = await supabase
    .from('submission_requirements')
    .update({ ...payload, updated_at: new Date().toISOString() })
    .eq('id', reqId)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function deleteRequirement(user, reqId) {
  if (!supabase) {
    const db = readDb()
    const idx = db.submission_requirements.findIndex((r) => r.id === reqId)
    if (idx === -1) {
      const err = new Error('Submission requirement not found')
      err.status = 404
      throw err
    }
    assertLeaderLocal(db, user, db.submission_requirements[idx].assignment_id)
    removeUploadedFileByUrl(db.submission_requirements[idx].file_url)
    db.submission_requirements.splice(idx, 1)
    writeDb(db)
    return { ok: true }
  }

  const { data: current, error: fetchError } = await supabase
    .from('submission_requirements')
    .select('id, assignment_id, file_url')
    .eq('id', reqId)
    .single()

  if (fetchError || !current) {
    const err = new Error('Submission requirement not found')
    err.status = 404
    throw err
  }

  await assertLeaderSupabase(user, current.assignment_id)

  if (current.file_url) {
    removeUploadedFileByUrl(current.file_url)
  }

  const { error } = await supabase.from('submission_requirements').delete().eq('id', reqId)
  if (error) throw error
  return { ok: true }
}

export async function attachFile(user, reqId, file) {
  if (!file) {
    const err = new Error('Please choose a file to attach')
    err.status = 400
    throw err
  }

  if (!supabase) {
    const db = readDb()
    const idx = db.submission_requirements.findIndex((r) => r.id === reqId)
    if (idx === -1) {
      removeUploadedFileByUrl(`/api/uploads/${file.filename}`)
      const err = new Error('Submission requirement not found')
      err.status = 404
      throw err
    }

    const current = db.submission_requirements[idx]
    try {
      assertLeaderLocal(db, user, current.assignment_id)
    } catch (err) {
      removeUploadedFileByUrl(`/api/uploads/${file.filename}`)
      throw err
    }

    const allowedExts = parseAllowedExtensions(current.file_type)
    const uploadedExt = path.extname(file.originalname || '').toLowerCase()

    if (allowedExts.length > 0 && !allowedExts.includes(uploadedExt)) {
      removeUploadedFileByUrl(`/api/uploads/${file.filename}`)
      const err = new Error(`Invalid file type. Expected: ${current.file_type}`)
      err.status = 400
      throw err
    }

    removeUploadedFileByUrl(current.file_url)

    db.submission_requirements[idx] = {
      ...current,
      file_name: file.originalname,
      file_url: `/api/uploads/${file.filename}`,
      mime_type: file.mimetype || 'application/octet-stream',
      file_size: file.size || 0,
    }
    writeDb(db)
    return db.submission_requirements[idx]
  }

  const { data: current, error: fetchError } = await supabase
    .from('submission_requirements')
    .select('*')
    .eq('id', reqId)
    .single()

  if (fetchError || !current) {
    removeUploadedFileByUrl(`/api/uploads/${file.filename}`)
    const err = new Error('Submission requirement not found')
    err.status = 404
    throw err
  }

  try {
    await assertLeaderSupabase(user, current.assignment_id)
  } catch (err) {
    removeUploadedFileByUrl(`/api/uploads/${file.filename}`)
    throw err
  }

  const allowedExts = parseAllowedExtensions(current.file_type)
  const uploadedExt = path.extname(file.originalname || '').toLowerCase()

  if (allowedExts.length > 0 && !allowedExts.includes(uploadedExt)) {
    removeUploadedFileByUrl(`/api/uploads/${file.filename}`)
    const err = new Error(`Invalid file type. Expected: ${current.file_type}`)
    err.status = 400
    throw err
  }

  removeUploadedFileByUrl(current.file_url)

  const { data, error } = await supabase
    .from('submission_requirements')
    .update({
      file_name: file.originalname,
      file_url: `/api/uploads/${file.filename}`,
      mime_type: file.mimetype || 'application/octet-stream',
      file_size: file.size || 0,
      updated_at: new Date().toISOString(),
    })
    .eq('id', reqId)
    .select()
    .single()

  if (error) {
    removeUploadedFileByUrl(`/api/uploads/${file.filename}`)
    throw error
  }
  return data
}

export async function detachFile(user, reqId) {
  if (!supabase) {
    const db = readDb()
    const idx = db.submission_requirements.findIndex((r) => r.id === reqId)
    if (idx === -1) {
      const err = new Error('Submission requirement not found')
      err.status = 404
      throw err
    }

    const current = db.submission_requirements[idx]
    assertLeaderLocal(db, user, current.assignment_id)
    removeUploadedFileByUrl(current.file_url)

    db.submission_requirements[idx] = {
      ...current,
      file_name: null,
      file_url: null,
      mime_type: null,
      file_size: null,
    }
    writeDb(db)
    return db.submission_requirements[idx]
  }

  const { data: current, error: fetchError } = await supabase
    .from('submission_requirements')
    .select('*')
    .eq('id', reqId)
    .single()

  if (fetchError || !current) {
    const err = new Error('Submission requirement not found')
    err.status = 404
    throw err
  }

  await assertLeaderSupabase(user, current.assignment_id)
  removeUploadedFileByUrl(current.file_url)

  const { data, error } = await supabase
    .from('submission_requirements')
    .update({
      file_name: null,
      file_url: null,
      mime_type: null,
      file_size: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', reqId)
    .select()
    .single()

  if (error) throw error
  return data
}