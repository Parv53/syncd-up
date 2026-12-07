import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import * as controller from '../controllers/auth.controller.js'

const router = Router()

router.post('/check-availability', controller.checkAvailability)
router.post('/login', controller.login)
router.post('/register', controller.register)
router.get('/me', requireAuth, controller.me)
router.patch('/me', requireAuth, controller.updateMe)

export default router
