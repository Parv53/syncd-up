import * as service from '../services/assignments.service.js'
import * as tagsService from '../services/tags.service.js'
import { assertAdmin, getMembership } from '../services/access.js'

export async function listSubjects(req, res, next) {
  try {
    const subjects = await service.listSubjects(req.user)
    res.json({ subjects })
  } catch (err) {
    next(err)
  }
}

export async function createSubject(req, res, next) {
  try {
    const subject = await service.createSubject(req.user.id, req.body)
    res.status(201).json({ subject })
  } catch (err) {
    next(err)
  }
}

export async function listAssignments(req, res, next) {
  try {
    const assignments = await service.listAssignments(req.user, { subjectId: req.query.subjectId })
    res.json({ assignments })
  } catch (err) {
    next(err)
  }
}

export async function getAssignment(req, res, next) {
  try {
    await getMembership(req.user, req.params.id)
    const assignment = await service.getAssignmentById(req.user, req.params.id)
    res.json({ assignment })
  } catch (err) {
    next(err)
  }
}

export async function createAssignment(req, res, next) {
  try {
    const assignment = await service.createAssignment(req.user, req.body)
    res.status(201).json({ assignment })
  } catch (err) {
    next(err)
  }
}

export async function updateAssignment(req, res, next) {
  try {
    await assertAdmin(req.user, req.params.id)
    const assignment = await service.updateAssignment(req.user, req.params.id, req.body)
    res.json({ assignment })
  } catch (err) {
    next(err)
  }
}

export async function deleteAssignment(req, res, next) {
  try {
    await assertAdmin(req.user, req.params.id)
    const result = await service.deleteAssignment(req.user.id, req.params.id)
    res.json(result)
  } catch (err) {
    next(err)
  }
}

export async function inviteMember(req, res, next) {
  try {
    await assertAdmin(req.user, req.params.id)
    const member = await service.inviteMember(req.user, req.params.id, req.body)
    res.status(201).json({ member })
  } catch (err) {
    next(err)
  }
}

export async function leaveAssignment(req, res, next) {
  try {
    const result = await service.leaveAssignment(req.user, req.params.id)
    res.json(result)
  } catch (err) {
    next(err)
  }
}

export async function leaveSubject(req, res, next) {
  try {
    const result = await service.leaveSubject(req.user, req.params.subjectId)
    res.json(result)
  } catch (err) {
    next(err)
  }
}

export async function joinAssignment(req, res, next) {
  try {
    const result = await service.joinAssignment(req.user, req.params.id)
    res.json(result)
  } catch (err) {
    next(err)
  }
}

export async function listTags(req, res, next) {
  try {
    const tags = await tagsService.listTags(req.user, req.params.id)
    res.json({ tags })
  } catch (err) {
    next(err)
  }
}

export async function createTag(req, res, next) {
  try {
    const tag = await tagsService.createTag(req.user, req.params.id, req.body)
    res.status(201).json({ tag })
  } catch (err) {
    next(err)
  }
}

export async function updateTag(req, res, next) {
  try {
    const tag = await tagsService.updateTag(req.user, req.params.id, req.params.tagId, req.body)
    res.json({ tag })
  } catch (err) {
    next(err)
  }
}

export async function deleteTag(req, res, next) {
  try {
    const result = await tagsService.deleteTag(req.user, req.params.id, req.params.tagId)
    res.json(result)
  } catch (err) {
    next(err)
  }
}

export async function updateMember(req, res, next) {
  try {
    const member = await tagsService.updateMember(req.user, req.params.id, req.params.memberId, req.body)
    res.json({ member })
  } catch (err) {
    next(err)
  }
}
