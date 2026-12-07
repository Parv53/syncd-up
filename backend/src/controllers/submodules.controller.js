import * as service from '../services/submodules.service.js'
import { getMembership } from '../services/access.js'

export async function list(req, res, next) {
  try {
    await getMembership(req.user, req.params.assignmentId)
    const submodules = await service.listByAssignment(req.params.assignmentId, req.user)
    res.json({ submodules })
  } catch (err) {
    next(err)
  }
}

export async function create(req, res, next) {
  try {
    const submodule = await service.createSubmodule(req.user, req.body)
    res.status(201).json({ submodule })
  } catch (err) {
    next(err)
  }
}

export async function listMessages(req, res, next) {
  try {
    await service.assertChatroomAccess(req.user, req.params.submoduleId)
    const result = await service.listMessages(req.params.submoduleId)
    res.json(result)
  } catch (err) {
    next(err)
  }
}

export async function postMessage(req, res, next) {
  try {
    await service.assertChatroomAccess(req.user, req.params.submoduleId)
    const message = await service.postMessage(req.user, req.params.submoduleId, req.body)
    service.clearTyping(req.user, req.params.submoduleId)
    res.status(201).json({ message })
  } catch (err) {
    next(err)
  }
}

export async function summarize(req, res, next) {
  try {
    await service.assertChatroomAccess(req.user, req.params.submoduleId)
    const summary = await service.summarizeChatroom(req.params.submoduleId)
    res.json({ summary })
  } catch (err) {
    next(err)
  }
}

export async function unread(req, res, next) {
  try {
    await getMembership(req.user, req.params.assignmentId)
    const { counts, mentions } = await service.getUnreadCounts(req.user, req.params.assignmentId)
    res.json({ unread: counts, mentions })
  } catch (err) {
    next(err)
  }
}

export async function markRead(req, res, next) {
  try {
    await service.assertChatroomAccess(req.user, req.params.submoduleId)
    res.json(await service.markChatroomRead(req.user, req.params.submoduleId))
  } catch (err) {
    next(err)
  }
}

export async function typing(req, res, next) {
  try {
    await service.assertChatroomAccess(req.user, req.params.submoduleId)
    res.json({ typing: service.getTypingNames(req.user, req.params.submoduleId) })
  } catch (err) {
    next(err)
  }
}

export async function setTyping(req, res, next) {
  try {
    await service.assertChatroomAccess(req.user, req.params.submoduleId)
    service.markTyping(req.user, req.params.submoduleId)
    res.json({ ok: true })
  } catch (err) {
    next(err)
  }
}

export async function listResources(req, res, next) {
  try {
    await service.assertChatroomAccess(req.user, req.params.submoduleId)
    const resources = await service.listResources(req.params.submoduleId)
    res.json({ resources })
  } catch (err) {
    next(err)
  }
}

export async function uploadResourceFile(req, res, next) {
  try {
    await service.assertChatroomAccess(req.user, req.params.submoduleId)
    const resource = await service.uploadResourceFile(req.user, req.params.submoduleId, req.file)
    res.status(201).json({ resource })
  } catch (err) {
    next(err)
  }
}

export async function createResourceLink(req, res, next) {
  try {
    await service.assertChatroomAccess(req.user, req.params.submoduleId)
    const resource = await service.createResourceLink(req.user, req.params.submoduleId, req.body)
    res.status(201).json({ resource })
  } catch (err) {
    next(err)
  }
}

export async function deleteResource(req, res, next) {
  try {
    await service.assertChatroomAccess(req.user, req.params.submoduleId)
    const result = await service.deleteResource(req.params.submoduleId, req.params.resourceId)
    res.json(result)
  } catch (err) {
    next(err)
  }
}