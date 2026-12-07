import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Router } from 'express'
import multer from 'multer'
import { requireAuth } from '../middleware/auth.js'
import * as controller from '../controllers/submodules.controller.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const UPLOADS_DIR = path.resolve(__dirname, '../../uploads')
fs.mkdirSync(UPLOADS_DIR, { recursive: true })

const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase()
        const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`
        cb(null, unique)
    },
})

const upload = multer({
    storage,
    limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB limit
})

const router = Router()

router.use(requireAuth)

router.get('/assignment/:assignmentId', controller.list)
router.get('/assignment/:assignmentId/unread', controller.unread)
router.post('/', controller.create)
router.get('/:submoduleId/messages', controller.listMessages)
router.post('/:submoduleId/messages', controller.postMessage)
router.post('/:submoduleId/read', controller.markRead)
router.get('/:submoduleId/typing', controller.typing)
router.post('/:submoduleId/typing', controller.setTyping)
router.post('/:submoduleId/summary', controller.summarize)

// Shared files & links sidebar routes
router.get('/:submoduleId/resources', controller.listResources)
router.post('/:submoduleId/resources/file', upload.single('file'), controller.uploadResourceFile)
router.post('/:submoduleId/resources/link', controller.createResourceLink)
router.delete('/:submoduleId/resources/:resourceId', controller.deleteResource)

export default router