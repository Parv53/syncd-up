import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import * as controller from '../controllers/assignments.controller.js'

const router = Router()

router.use(requireAuth)

router.get('/subjects', controller.listSubjects)
router.post('/subjects', controller.createSubject)
router.post('/subjects/:subjectId/leave', controller.leaveSubject)

router.get('/', controller.listAssignments)
router.post('/', controller.createAssignment)
router.get('/:id', controller.getAssignment)
router.patch('/:id', controller.updateAssignment)
router.delete('/:id', controller.deleteAssignment)
router.post('/:id/members', controller.inviteMember)
router.post('/:id/join', controller.joinAssignment)
router.post('/:id/leave', controller.leaveAssignment)

router.get('/:id/tags', controller.listTags)
router.post('/:id/tags', controller.createTag)
router.patch('/:id/tags/:tagId', controller.updateTag)
router.delete('/:id/tags/:tagId', controller.deleteTag)
router.patch('/:id/members/:memberId', controller.updateMember)

export default router
