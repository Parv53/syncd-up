import { Router } from 'express'
import authRoutes from './auth.routes.js'
import assignmentRoutes from './assignments.routes.js'
import submoduleRoutes from './submodules.routes.js'
import taskRoutes from './tasks.routes.js'
import submissionRoutes from './submissions.routes.js'
import notificationRoutes from './notifications.routes.js'

const router = Router()

router.use('/auth', authRoutes)
router.use('/assignments', assignmentRoutes)
router.use('/submodules', submoduleRoutes)
router.use('/tasks', taskRoutes)
router.use('/submissions', submissionRoutes)
router.use('/notifications', notificationRoutes)

export default router
