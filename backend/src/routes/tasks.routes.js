import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import * as controller from '../controllers/tasks.controller.js'

const router = Router()

router.use(requireAuth)

router.get('/assignment/:assignmentId', controller.list)
router.post('/', controller.create)
router.patch('/:taskId', controller.update)
router.delete('/:taskId', controller.remove)

export default router
