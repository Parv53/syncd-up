import * as service from '../services/tasks.service.js'

export async function list(req, res, next) {
  try {
    const tasks = await service.listByAssignment(req.user, req.params.assignmentId)
    res.json({ tasks })
  } catch (err) {
    next(err)
  }
}

export async function create(req, res, next) {
  try {
    const task = await service.createTask(req.user, req.body)
    res.status(201).json({ task })
  } catch (err) {
    next(err)
  }
}

export async function update(req, res, next) {
  try {
    const task = await service.updateTask(req.user, req.params.taskId, req.body)
    res.json({ task })
  } catch (err) {
    next(err)
  }
}

export async function remove(req, res, next) {
  try {
    const result = await service.deleteTask(req.user, req.params.taskId)
    res.json(result)
  } catch (err) {
    next(err)
  }
}
