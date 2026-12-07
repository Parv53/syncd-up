import { useState } from 'react'
import { api } from '@/shared/api.js'
import { CloseIcon, EditIcon, FolderIcon, TrashIcon } from '@/shared/Icons.jsx'

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp'])
const TEXT_EXTS = new Set([
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.sql',
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.py',
  '.java',
  '.c',
  '.cpp',
  '.html',
  '.css',
  '.xml',
  '.log',
])

function getFileExtension(filename) {
  const idx = String(filename || '').lastIndexOf('.')
  return idx >= 0 ? filename.slice(idx).toLowerCase() : ''
}

function parseAcceptAttr(fileType) {
  if (!fileType || !fileType.trim()) return undefined
  const normalized = fileType.trim().toLowerCase()
  if (normalized === 'any' || normalized === 'all' || normalized === '*') return undefined
  const exts = normalized
    .split(/[,/|;]+/)
    .map((part) => part.trim().replace(/^\.+/, ''))
    .filter((part) => /^[a-z0-9]{1,10}$/.test(part))
    .map((ext) => `.${ext}`)
  return exts.length > 0 ? exts.join(',') : undefined
}

function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function SubmissionChecklist({
  assignmentId,
  requirements,
  isLeader = false,
  onRequirementsChange,
}) {
  const [title, setTitle] = useState('')
  const [fileType, setFileType] = useState('')
  const [adding, setAdding] = useState(false)
  const [uploadingId, setUploadingId] = useState(null)
  const [detachingId, setDetachingId] = useState(null)

  const [editingReq, setEditingReq] = useState(null)
  const [editTitle, setEditTitle] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  const [confirmDeleteReq, setConfirmDeleteReq] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const [error, setError] = useState('')
  const [previewReq, setPreviewReq] = useState(null)

  const handleAdd = async (e) => {
    e.preventDefault()
    if (!isLeader || !title.trim() || adding) return
    setError('')
    setAdding(true)
    try {
      const { requirement } = await api('/submissions', {
        method: 'POST',
        body: {
          assignment_id: assignmentId,
          title: title.trim(),
          file_type: fileType.trim(),
        },
      })
      onRequirementsChange([...requirements, requirement])
      setTitle('')
      setFileType('')
    } catch (err) {
      setError(err.message || 'Could not add submission requirement.')
    } finally {
      setAdding(false)
    }
  }

  const toggleRequirement = async (req) => {
    if (!isLeader) return
    setError('')
    try {
      const { requirement } = await api(`/submissions/${req.id}`, {
        method: 'PATCH',
        body: { is_completed: !req.is_completed },
      })
      onRequirementsChange(requirements.map((r) => (r.id === req.id ? requirement : r)))
    } catch (err) {
      setError(err.message || 'Could not update requirement.')
    }
  }

  const openEditModal = (req) => {
    if (!isLeader) return
    setError('')
    setEditingReq(req)
    setEditTitle(req.title || '')
  }

  const handleEditSubmit = async (e) => {
    e.preventDefault()
    if (!isLeader || !editingReq || !editTitle.trim() || savingEdit) return
    setError('')
    setSavingEdit(true)
    try {
      const { requirement } = await api(`/submissions/${editingReq.id}`, {
        method: 'PATCH',
        body: { title: editTitle.trim() },
      })
      onRequirementsChange(requirements.map((r) => (r.id === editingReq.id ? requirement : r)))
      if (previewReq?.id === editingReq.id) {
        setPreviewReq(requirement)
      }
      setEditingReq(null)
    } catch (err) {
      setError(err.message || 'Could not update requirement title.')
    } finally {
      setSavingEdit(false)
    }
  }

  const attachFile = async (req, event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!isLeader || !file) return

    setError('')
    setUploadingId(req.id)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const { requirement } = await api(`/submissions/${req.id}/file`, {
        method: 'POST',
        body: formData,
      })
      onRequirementsChange(requirements.map((r) => (r.id === req.id ? requirement : r)))
    } catch (err) {
      setError(err.message || 'Could not attach file.')
    } finally {
      setUploadingId(null)
    }
  }

  const detachFile = async (req) => {
    if (!isLeader || detachingId) return
    setError('')
    setDetachingId(req.id)
    try {
      const { requirement } = await api(`/submissions/${req.id}/file`, {
        method: 'DELETE',
      })
      if (previewReq?.id === req.id) setPreviewReq(null)
      onRequirementsChange(requirements.map((r) => (r.id === req.id ? requirement : r)))
    } catch (err) {
      setError(err.message || 'Could not detach file.')
    } finally {
      setDetachingId(null)
    }
  }

  const handleConfirmDelete = async () => {
    if (!isLeader || !confirmDeleteReq || deleting) return
    const targetId = confirmDeleteReq.id
    setError('')
    setDeleting(true)
    try {
      await api(`/submissions/${targetId}`, { method: 'DELETE' })
      if (previewReq?.id === targetId) setPreviewReq(null)
      onRequirementsChange(requirements.filter((r) => r.id !== targetId))
      setConfirmDeleteReq(null)
    } catch (err) {
      setError(err.message || 'Could not remove submission requirement.')
    } finally {
      setDeleting(false)
    }
  }

  const previewExt = previewReq ? getFileExtension(previewReq.file_name) : ''
  const isPreviewImage =
    previewReq && (previewReq.mime_type?.startsWith('image/') || IMAGE_EXTS.has(previewExt))
  const isPreviewPdf =
    previewReq && (previewReq.mime_type === 'application/pdf' || previewExt === '.pdf')
  const isPreviewText =
    previewReq && (previewReq.mime_type?.startsWith('text/') || TEXT_EXTS.has(previewExt))

  return (
    <div className="panel-card">
      <div className="panel-head">
        <div>
          <h3>Submission Checklist</h3>
          <p>
            {isLeader
              ? 'Manage deliverables, attach final files, and verify items before submission.'
              : 'View required deliverables and inspect attached submission files.'}
          </p>
        </div>
      </div>

      {isLeader && (
        <form className="inline-add-form" onSubmit={handleAdd}>
          <input
            className="field-input"
            style={{ flex: '2 1 240px' }}
            placeholder="Add a submission requirement (e.g. Final report)..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            className="field-input"
            style={{ flex: '1 1 160px', maxWidth: 220 }}
            placeholder="File type (e.g. PDF, DOCX)"
            value={fileType}
            onChange={(e) => setFileType(e.target.value)}
            aria-label="Accepted file type"
          />
          <button type="submit" className="primary-button" disabled={adding}>
            {adding ? 'Adding...' : '+ Add requirement'}
          </button>
        </form>
      )}

      {error && <div className="error-banner">{error}</div>}

      {requirements.length === 0 ? (
        <div className="empty-state">No submission requirements added yet.</div>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {requirements.map((req) => {
            const isUploading = uploadingId === req.id
            const isDetaching = detachingId === req.id
            const sizeLabel = formatFileSize(req.file_size)

            return (
              <div className="task-row" key={req.id} style={{ gridTemplateColumns: 'auto 1fr auto' }}>
                <button
                  type="button"
                  disabled={!isLeader}
                  className={`task-check-btn ${req.is_completed ? 'done' : ''} ${!isLeader ? 'readonly' : ''
                    }`}
                  onClick={isLeader ? () => toggleRequirement(req) : undefined}
                  aria-label={
                    isLeader
                      ? `Toggle ${req.title}`
                      : `${req.title} (${req.is_completed ? 'Completed' : 'Pending'})`
                  }
                >
                  {req.is_completed ? '✓' : ''}
                </button>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span
                      className={req.is_completed ? 'task-title-done' : ''}
                      style={{
                        fontSize: 13,
                        fontWeight: 600,
                        color: req.is_completed ? '#8f9b98' : '#233135',
                      }}
                    >
                      {req.title}
                    </span>
                    {req.file_type && <span className="file-type-badge">{req.file_type}</span>}
                  </div>
                  <div style={{ fontSize: 11, color: '#78928c', marginTop: 3 }}>
                    {req.file_name ? (
                      <>
                        Attached:{' '}
                        {req.file_url ? (
                          <button
                            type="button"
                            className="link-button"
                            onClick={() => setPreviewReq(req)}
                          >
                            {req.file_name}
                          </button>
                        ) : (
                          req.file_name
                        )}
                        {sizeLabel ? ` (${sizeLabel})` : ''}
                      </>
                    ) : (
                      'No file attached yet'
                    )}
                  </div>
                </div>
                <div className="submission-row-actions">
                  {req.file_url && (
                    <button
                      type="button"
                      className="primary-button"
                      style={{ padding: '8px 12px' }}
                      onClick={() => setPreviewReq(req)}
                    >
                      View file
                    </button>
                  )}

                  {isLeader && req.file_url && (
                    <button
                      type="button"
                      className="btn-detach"
                      disabled={isDetaching || isUploading}
                      onClick={() => detachFile(req)}
                      title="Remove attached file"
                    >
                      {isDetaching ? 'Detaching...' : 'Detach'}
                    </button>
                  )}

                  {isLeader && (
                    <>
                      <button
                        type="button"
                        className="icon-btn-neutral"
                        onClick={() => openEditModal(req)}
                        aria-label={`Edit ${req.title}`}
                        title="Edit requirement title"
                      >
                        <span className="meta-icon" style={{ width: 15, height: 15 }}>
                          <EditIcon />
                        </span>
                      </button>

                      <button
                        type="button"
                        className="icon-btn-danger"
                        onClick={() => setConfirmDeleteReq(req)}
                        aria-label={`Delete ${req.title}`}
                        title="Delete requirement"
                      >
                        <span className="meta-icon" style={{ width: 15, height: 15 }}>
                          <TrashIcon />
                        </span>
                      </button>

                      <label
                        className="secondary-button"
                        style={{ cursor: 'pointer', padding: '8px 12px' }}
                      >
                        {isUploading ? 'Uploading...' : req.file_name ? 'Replace file' : 'Attach file'}
                        <input
                          type="file"
                          accept={parseAcceptAttr(req.file_type)}
                          disabled={isUploading}
                          style={{ display: 'none' }}
                          onChange={(e) => attachFile(req, e)}
                        />
                      </label>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {isLeader && editingReq && (
        <div
          className="modal-backdrop"
          onMouseDown={() => !savingEdit && setEditingReq(null)}
        >
          <form
            className="modal"
            onSubmit={handleEditSubmit}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="close-button"
              onClick={() => !savingEdit && setEditingReq(null)}
              aria-label="Close"
            >
              <CloseIcon />
            </button>
            <span className="modal-icon teal">
              <EditIcon />
            </span>
            <h2>Edit requirement</h2>
            <p>Update the title for this submission requirement.</p>
            <label>
              Requirement title
              <input
                autoFocus
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="e.g. Final PDF report"
              />
            </label>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                disabled={savingEdit}
                onClick={() => setEditingReq(null)}
              >
                Cancel
              </button>
              <button type="submit" className="primary-button" disabled={savingEdit}>
                {savingEdit ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {isLeader && confirmDeleteReq && (
        <div
          className="modal-backdrop"
          onMouseDown={() => !deleting && setConfirmDeleteReq(null)}
        >
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-req-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="close-button"
              onClick={() => !deleting && setConfirmDeleteReq(null)}
              aria-label="Close"
            >
              <CloseIcon />
            </button>
            <span className="modal-icon">
              <TrashIcon />
            </span>
            <h2 id="delete-req-title">Delete submission requirement?</h2>
            <p>
              Are you sure you want to delete <strong>{confirmDeleteReq.title}</strong>?
              {confirmDeleteReq.file_name && (
                <>
                  {' '}
                  The attached file (<strong>{confirmDeleteReq.file_name}</strong>) will also be
                  permanently removed.
                </>
              )}
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                disabled={deleting}
                onClick={() => setConfirmDeleteReq(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="danger-button"
                disabled={deleting}
                onClick={handleConfirmDelete}
              >
                {deleting ? 'Deleting...' : 'Delete requirement'}
              </button>
            </div>
          </div>
        </div>
      )}

      {previewReq && (
        <div className="modal-backdrop" onMouseDown={() => setPreviewReq(null)}>
          <div
            className="modal modal-preview"
            role="dialog"
            aria-modal="true"
            aria-labelledby="file-preview-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="close-button"
              onClick={() => setPreviewReq(null)}
              aria-label="Close"
            >
              <CloseIcon />
            </button>

            <div className="file-preview-head">
              <span className="modal-icon teal" style={{ marginBottom: 0 }}>
                <FolderIcon />
              </span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="eyebrow" style={{ marginBottom: 4 }}>
                  {previewReq.title}
                  {previewReq.file_type ? ` · ${previewReq.file_type}` : ''}
                </div>
                <h2 id="file-preview-title" className="file-preview-filename">
                  {previewReq.file_name}
                </h2>
                {previewReq.file_size > 0 && (
                  <p style={{ fontSize: 11, color: '#7c8987', marginTop: 2 }}>
                    {formatFileSize(previewReq.file_size)}
                  </p>
                )}
              </div>
            </div>

            <div className="file-preview-body">
              {isPreviewImage ? (
                <img
                  src={previewReq.file_url}
                  alt={previewReq.file_name}
                  className="file-preview-image"
                />
              ) : isPreviewPdf || isPreviewText ? (
                <iframe
                  src={previewReq.file_url}
                  title={previewReq.file_name}
                  className="file-preview-frame"
                />
              ) : (
                <div className="file-preview-fallback">
                  <p>
                    Inline preview is not available in the browser for{' '}
                    <strong>{previewExt || 'this file format'}</strong>.
                  </p>
                  <a
                    href={previewReq.file_url}
                    download={previewReq.file_name}
                    target="_blank"
                    rel="noreferrer"
                    className="primary-button"
                  >
                    Download / Open file
                  </a>
                </div>
              )}
            </div>

            <div className="modal-actions">
              <a
                href={previewReq.file_url}
                download={previewReq.file_name}
                target="_blank"
                rel="noreferrer"
                className="secondary-button"
              >
                Download
              </a>
              <button
                type="button"
                className="primary-button"
                onClick={() => setPreviewReq(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}