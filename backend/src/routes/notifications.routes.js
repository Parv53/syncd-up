import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import * as controller from '../controllers/notifications.controller.js'

const router = Router()

router.use(requireAuth)

router.get('/', controller.list)
router.patch('/:notificationId/read', controller.markRead)
router.post('/read-all', controller.markAllRead)
router.delete('/read', controller.clearRead)
router.delete('/:notificationId', controller.removeOne)

export default router
