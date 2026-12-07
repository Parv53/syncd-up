import * as service from '../services/notifications.service.js'
import { checkUpcomingDeadlines } from '../jobs/deadlineReminder.js'

export async function list(req, res, next) {
  try {
    await checkUpcomingDeadlines()
    const notifications = await service.listForUser(req.user.id)
    res.json({ notifications })
  } catch (err) {
    next(err)
  }
}

export async function markRead(req, res, next) {
  try {
    const notification = await service.markRead(req.user.id, req.params.notificationId)
    res.json({ notification })
  } catch (err) {
    next(err)
  }
}

export async function markAllRead(req, res, next) {
  try {
    const result = await service.markAllRead(req.user.id)
    res.json(result)
  } catch (err) {
    next(err)
  }
}

export async function clearRead(req, res, next) {
  try {
    const result = await service.deleteRead(req.user.id)
    res.json(result)
  } catch (err) {
    next(err)
  }
}

export async function removeOne(req, res, next) {
  try {
    const result = await service.deleteOne(req.user.id, req.params.notificationId)
    res.json(result)
  } catch (err) {
    next(err)
  }
}
