import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { Router } from 'express'
import multer from 'multer'
import { requireAuth } from '../middleware/auth.js'
import * as controller from '../controllers/submissions.controller.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const UPLOADS_DIR = path.resolve(__dirname, '../../uploads')
fs.mkdirSync(UPLOADS_DIR, { recursive: true })

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, UPLOADS_DIR)
    },
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase()
        const safeExt = /^[.a-z0-9]{1,12}$/.test(ext) ? ext : ''
        cb(null, `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${safeExt}`)
    },
})

const upload = multer({
    storage,
    limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB max
})

const router = Router()

router.use(requireAuth)

router.get('/assignment/:assignmentId', controller.list)
router.post('/', controller.create)
router.patch('/:requirementId', controller.update)
router.delete('/:requirementId', controller.remove)
router.post('/:requirementId/file', upload.single('file'), controller.uploadFile)
router.delete('/:requirementId/file', controller.detachFile)

export default router