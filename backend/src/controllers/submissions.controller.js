import * as service from '../services/submissions.service.js'

export async function list(req, res, next) {
  try {
    const requirements = await service.listByAssignment(req.params.assignmentId)
    res.json({ requirements })
  } catch (err) {
    next(err)
  }
}

export async function create(req, res, next) {
  try {
    const requirement = await service.createRequirement(req.user, req.body)
    res.status(201).json({ requirement })
  } catch (err) {
    next(err)
  }
}

export async function update(req, res, next) {
  try {
    const requirement = await service.updateRequirement(
      req.user,
      req.params.requirementId,
      req.body,
    )
    res.json({ requirement })
  } catch (err) {
    next(err)
  }
}

export async function remove(req, res, next) {
  try {
    const result = await service.deleteRequirement(req.user, req.params.requirementId)
    res.json(result)
  } catch (err) {
    next(err)
  }
}

export async function uploadFile(req, res, next) {
  try {
    const requirement = await service.attachFile(req.user, req.params.requirementId, req.file)
    res.json({ requirement })
  } catch (err) {
    next(err)
  }
}

export async function detachFile(req, res, next) {
  try {
    const requirement = await service.detachFile(req.user, req.params.requirementId)
    res.json({ requirement })
  } catch (err) {
    next(err)
  }
}