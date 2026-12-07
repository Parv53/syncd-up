import { useState } from 'react'
import { api } from '@/shared/api.js'
import {
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  CopyIcon,
  AdminIcon,
  EditIcon,
  TrashIcon,
  UsersIcon,
} from '@/shared/Icons.jsx'
import QrCodeSvg from '@/shared/QrCodeSvg.jsx'

const TAG_COLORS = [
  '#2f8f83', // teal
  '#e0793a', // orange
  '#6c63d9', // violet
  '#d9534f', // red
  '#3b82f6', // blue
  '#c9a227', // gold
  '#d6659b', // pink
  '#4f9d3b', // green
]

const NO_ACCESS_TEXT = 'You do not have access to do this. Only members with admin privileges can.'

function ColorPicker({ value, onChange }) {
  return (
    <div className="gm-color-picker" role="radiogroup" aria-label="Tag colour">
      {TAG_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          role="radio"
          aria-checked={value === color}
          aria-label={color}
          className={`gm-swatch ${value === color ? 'selected' : ''}`}
          style={{ background: color }}
          onClick={() => onChange(color)}
        />
      ))}
    </div>
  )
}

export default function GroupMembersPanel({
  assignmentId,
  assignmentTitle,
  members,
  tags = [],
  isAdmin = false,
  currentUserId,
  currentUserEmail,
  onMembersChange,
  onTagsChange,
}) {
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  // Collapsible sections ("all" = All Members, otherwise a tag id)
  const [openSections, setOpenSections] = useState(() => new Set(['all']))

  // "No access" popup
  const [noAccess, setNoAccess] = useState(false)

  // Groups (tags) modal
  const [isGroupsOpen, setIsGroupsOpen] = useState(false)
  const [newTagName, setNewTagName] = useState('')
  const [newTagColor, setNewTagColor] = useState(TAG_COLORS[0])
  const [groupsError, setGroupsError] = useState('')
  const [savingTag, setSavingTag] = useState(false)
  const [editingTagId, setEditingTagId] = useState(null)
  const [editTagName, setEditTagName] = useState('')
  const [editTagColor, setEditTagColor] = useState(TAG_COLORS[0])
  const [confirmDeleteTag, setConfirmDeleteTag] = useState(null)

  // Edit member modal
  const [editingMember, setEditingMember] = useState(null)
  const [editTagId, setEditTagId] = useState('')
  const [editIsCrown, setEditIsCrown] = useState(false)
  const [savingMember, setSavingMember] = useState(false)
  const [memberError, setMemberError] = useState('')

  const inviteUrl = `${window.location.origin}/assignments/join/${assignmentId}`

  const isYou = (member) =>
    Boolean(
      (currentUserId && member.user_id === currentUserId) ||
      (currentUserEmail && member.email?.toLowerCase() === currentUserEmail.toLowerCase()),
    )

  const tagById = (id) => tags.find((t) => t.id === id) || null

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  const toggleSection = (key) => {
    setOpenSections((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  // ---------- Groups (tags) ----------

  const openGroups = () => {
    setGroupsError('')
    setNewTagName('')
    setEditingTagId(null)
    setConfirmDeleteTag(null)
    setIsGroupsOpen(true)
  }

  const handleCreateTag = async (e) => {
    e.preventDefault()
    const name = newTagName.trim()
    if (!name || savingTag) return
    if (tags.some((t) => t.name.toLowerCase() === name.toLowerCase())) {
      setGroupsError('A tag with this name already exists.')
      return
    }
    setGroupsError('')
    setSavingTag(true)
    try {
      const { tag } = await api(`/assignments/${assignmentId}/tags`, {
        method: 'POST',
        body: { name, color: newTagColor },
      })
      onTagsChange([...tags, tag])
      setNewTagName('')
    } catch (err) {
      if (/do not have access/i.test(err.message)) {
        setIsGroupsOpen(false)
        setNoAccess(true)
      } else {
        setGroupsError(err.message || 'Could not create tag.')
      }
    } finally {
      setSavingTag(false)
    }
  }

  const startEditTag = (tag) => {
    setGroupsError('')
    setConfirmDeleteTag(null)
    setEditingTagId(tag.id)
    setEditTagName(tag.name)
    setEditTagColor(tag.color)
  }

  const handleSaveTag = async (tag) => {
    const name = editTagName.trim()
    if (!name || savingTag) return
    if (tags.some((t) => t.id !== tag.id && t.name.toLowerCase() === name.toLowerCase())) {
      setGroupsError('A tag with this name already exists.')
      return
    }
    setGroupsError('')
    setSavingTag(true)
    try {
      const { tag: updated } = await api(`/assignments/${assignmentId}/tags/${tag.id}`, {
        method: 'PATCH',
        body: { name, color: editTagColor },
      })
      onTagsChange(tags.map((t) => (t.id === tag.id ? updated : t)))
      setEditingTagId(null)
    } catch (err) {
      if (/do not have access/i.test(err.message)) {
        setIsGroupsOpen(false)
        setNoAccess(true)
      } else {
        setGroupsError(err.message || 'Could not update tag.')
      }
    } finally {
      setSavingTag(false)
    }
  }

  const handleDeleteTag = async (tag) => {
    if (savingTag) return
    setGroupsError('')
    setSavingTag(true)
    try {
      await api(`/assignments/${assignmentId}/tags/${tag.id}`, { method: 'DELETE' })
      onTagsChange(tags.filter((t) => t.id !== tag.id))
      // Members of the deleted tag go back to having no tag
      onMembersChange(members.map((m) => (m.tag_id === tag.id ? { ...m, tag_id: null } : m)))
      setOpenSections((prev) => {
        const next = new Set(prev)
        next.delete(tag.id)
        return next
      })
      setConfirmDeleteTag(null)
    } catch (err) {
      if (/do not have access/i.test(err.message)) {
        setIsGroupsOpen(false)
        setNoAccess(true)
      } else {
        setGroupsError(err.message || 'Could not delete tag.')
      }
    } finally {
      setSavingTag(false)
    }
  }

  // ---------- Edit member ----------

  const openEditMember = (member) => {
    // Only members with admin privileges can edit tags (and admin privileges), including their own
    if (!isAdmin) {
      setNoAccess(true)
      return
    }
    setMemberError('')
    setEditingMember(member)
    setEditTagId(member.tag_id || '')
    setEditIsCrown(member.role === 'Leader')
  }

  const closeEditMember = () => {
    if (savingMember) return
    setEditingMember(null)
    setMemberError('')
  }

  const handleCrownToggle = () => {
    if (!isAdmin) {
      setNoAccess(true)
      return
    }
    setEditIsCrown((prev) => !prev)
  }

  const handleSaveMember = async (e) => {
    e.preventDefault()
    if (!editingMember || savingMember) return

    const body = {}
    const nextTagId = editTagId || null
    if (nextTagId !== (editingMember.tag_id || null)) body.tag_id = nextTagId
    const nextRole = editIsCrown ? 'Leader' : 'Member'
    if (nextRole !== editingMember.role) body.role = nextRole

    if (Object.keys(body).length === 0) {
      setEditingMember(null)
      return
    }

    setMemberError('')
    setSavingMember(true)
    try {
      const { member: updated } = await api(
        `/assignments/${assignmentId}/members/${editingMember.id}`,
        { method: 'PATCH', body },
      )
      onMembersChange(members.map((m) => (m.id === editingMember.id ? { ...m, ...updated } : m)))
      setEditingMember(null)
    } catch (err) {
      if (/do not have access/i.test(err.message)) {
        setEditingMember(null)
        setNoAccess(true)
      } else {
        setMemberError(err.message || 'Could not update member.')
      }
    } finally {
      setSavingMember(false)
    }
  }

  // ---------- Rendering ----------

  const sections = [
    { key: 'all', name: 'All Members', color: null, list: members },
    ...tags.map((tag) => ({
      key: tag.id,
      name: tag.name,
      color: tag.color,
      list: members.filter((m) => m.tag_id === tag.id),
    })),
  ]

  const renderMember = (member, index, showTagChip) => {
    const tag = tagById(member.tag_id)
    const you = isYou(member)
    const isCrown = member.role === 'Leader'

    return (
      <div className="member-row" key={member.id || index}>
        <div className={`member-avatar tone-${index % 4}`}>
          {member.initials || member.name?.slice(0, 2).toUpperCase() || 'M'}
        </div>
        <div className="member-meta">
          <div className="member-name">
            <span>{member.name}</span>
            {isCrown && (
              <span className="role-badge leader admin-badge" title="Admin privileges">
                <AdminIcon />
              </span>
            )}
            {you && <span className="you-tag">You</span>}
            {showTagChip && tag && (
              <span
                className="gm-tag-chip"
                style={{ color: tag.color, background: `${tag.color}1f`, borderColor: `${tag.color}55` }}
              >
                {tag.name}
              </span>
            )}
          </div>
          <div className="member-email">{member.email || 'No email listed'}</div>
        </div>
        {isAdmin && (
          <button
            type="button"
            className="task-action-btn edit gm-edit-btn"
            onClick={() => openEditMember(member)}
            title={`Edit ${member.name}`}
            aria-label={`Edit ${member.name}`}
          >
            <EditIcon />
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="panel-card">
      <div className="panel-head">
        <div>
          <h3>Group members</h3>
          <p>
            {members.length} {members.length === 1 ? 'member' : 'members'} in this team room.
          </p>
        </div>
        <div className="gm-head-actions">
          {isAdmin && (
            <button type="button" className="secondary-button" onClick={openGroups}>
              <span className="meta-icon">
                <UsersIcon />
              </span>
              Groups
            </button>
          )}
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              setCopied(false)
              setIsInviteModalOpen(true)
            }}
          >
            + Invite Member
          </button>
        </div>
      </div>

      {members.length === 0 ? (
        <div className="empty-state">No members in this group yet.</div>
      ) : (
        <div className="gm-sections">
          {sections.map((section) => {
            const isOpen = openSections.has(section.key)
            const accent = section.color
            return (
              <section
                key={section.key}
                className={`gm-section ${isOpen ? 'open' : ''}`}
                style={
                  accent
                    ? { borderColor: `${accent}66`, background: `${accent}0f` }
                    : undefined
                }
              >
                <button
                  type="button"
                  className="gm-section-head"
                  aria-expanded={isOpen}
                  onClick={() => toggleSection(section.key)}
                  style={accent ? { background: `${accent}1f` } : undefined}
                >
                  <span
                    className="gm-section-dot"
                    style={{ background: accent || '#7c8987' }}
                    aria-hidden="true"
                  />
                  <span className="gm-section-name" style={accent ? { color: accent } : undefined}>
                    {section.name}
                  </span>
                  <span
                    className="gm-section-count"
                    style={accent ? { color: accent, background: `${accent}26` } : undefined}
                  >
                    {section.list.length}
                  </span>
                  <span className={`gm-chevron ${isOpen ? 'open' : ''}`}>
                    <ChevronDownIcon />
                  </span>
                </button>

                {isOpen && (
                  <div className="gm-section-body">
                    {section.list.length === 0 ? (
                      <div className="gm-section-empty">No members in this group yet.</div>
                    ) : (
                      <div className="member-list">
                        {section.list.map((member, index) =>
                          renderMember(member, index, section.key === 'all'),
                        )}
                      </div>
                    )}
                  </div>
                )}
              </section>
            )
          })}
        </div>
      )}

      {/* ---------- Invite modal ---------- */}
      {isInviteModalOpen && (
        <div className="modal-backdrop" onMouseDown={() => setIsInviteModalOpen(false)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="invite-member-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="close-button"
              onClick={() => setIsInviteModalOpen(false)}
              aria-label="Close"
            >
              <CloseIcon />
            </button>
            <span className="modal-icon teal">
              <UsersIcon />
            </span>
            <h2 id="invite-member-title">Invite member</h2>
            <p>
              Scan the QR code or share the invite link to join{' '}
              <strong>{assignmentTitle || 'this team room'}</strong>.
            </p>

            <div className="invite-qr-section">
              <div className="invite-qr-card">
                <QrCodeSvg value={inviteUrl} size={168} />
              </div>
              <p className="invite-qr-caption">Scan with a phone camera to open the invite link</p>
            </div>

            <div className="invite-link-section">
              <label htmlFor="invite-link-input">Shareable invite link</label>
              <div className="invite-link-row">
                <input
                  id="invite-link-input"
                  type="text"
                  readOnly
                  value={inviteUrl}
                  onFocus={(e) => e.target.select()}
                />
                <button type="button" className="primary-button" onClick={handleCopyLink}>
                  <span className="meta-icon">{copied ? <CheckIcon /> : <CopyIcon />}</span>
                  {copied ? 'Copied!' : 'Copy link'}
                </button>
              </div>
              <p className="invite-hint">
                Anyone signed in to SYNCD-UP who opens this link will join as a group member.
              </p>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setIsInviteModalOpen(false)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- Groups (tags) modal ---------- */}
      {isGroupsOpen && (
        <div className="modal-backdrop" onMouseDown={() => !savingTag && setIsGroupsOpen(false)}>
          <div
            className="modal gm-groups-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="groups-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="close-button"
              onClick={() => setIsGroupsOpen(false)}
              aria-label="Close"
            >
              <CloseIcon />
            </button>
            <span className="modal-icon teal">
              <UsersIcon />
            </span>
            <h2 id="groups-title">Groups</h2>
            <p>
              Create tags for this room. Each tag gets its own dropdown list in Group Members, and each
              member can have one tag.
            </p>

            <form className="gm-create-tag" onSubmit={handleCreateTag}>
              <label>
                New tag name
                <input
                  autoFocus
                  value={newTagName}
                  maxLength={30}
                  onChange={(e) => {
                    setNewTagName(e.target.value)
                    setGroupsError('')
                  }}
                  placeholder="e.g. Frontend, Research, Presentation"
                />
              </label>
              <div className="gm-field-label">Colour</div>
              <ColorPicker value={newTagColor} onChange={setNewTagColor} />
              <button
                type="submit"
                className="primary-button gm-create-btn"
                disabled={savingTag || !newTagName.trim()}
              >
                {savingTag && !editingTagId ? 'Creating...' : 'Create tag'}
              </button>
            </form>

            {groupsError && (
              <div className="error-banner" style={{ marginTop: 12, marginBottom: 0 }}>
                {groupsError}
              </div>
            )}

            <div className="gm-field-label" style={{ marginTop: 18 }}>
              Existing tags ({tags.length})
            </div>
            {tags.length === 0 ? (
              <div className="gm-section-empty">No tags yet. Create your first one above.</div>
            ) : (
              <div className="gm-tag-list">
                {tags.map((tag) => {
                  const count = members.filter((m) => m.tag_id === tag.id).length
                  if (editingTagId === tag.id) {
                    return (
                      <div className="gm-tag-row editing" key={tag.id}>
                        <input
                          className="gm-tag-edit-input"
                          value={editTagName}
                          maxLength={30}
                          autoFocus
                          onChange={(e) => {
                            setEditTagName(e.target.value)
                            setGroupsError('')
                          }}
                        />
                        <ColorPicker value={editTagColor} onChange={setEditTagColor} />
                        <div className="gm-tag-row-actions">
                          <button
                            type="button"
                            className="secondary-button"
                            disabled={savingTag}
                            onClick={() => {
                              setEditingTagId(null)
                              setGroupsError('')
                            }}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="primary-button"
                            disabled={savingTag || !editTagName.trim()}
                            onClick={() => handleSaveTag(tag)}
                          >
                            {savingTag ? 'Saving...' : 'Save'}
                          </button>
                        </div>
                      </div>
                    )
                  }

                  if (confirmDeleteTag === tag.id) {
                    return (
                      <div className="gm-tag-row confirm" key={tag.id}>
                        <p>
                          Delete <strong>{tag.name}</strong>? Its {count}{' '}
                          {count === 1 ? 'member goes' : 'members go'} back to having no tag.
                        </p>
                        <div className="gm-tag-row-actions">
                          <button
                            type="button"
                            className="secondary-button"
                            disabled={savingTag}
                            onClick={() => setConfirmDeleteTag(null)}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="danger-button"
                            disabled={savingTag}
                            onClick={() => handleDeleteTag(tag)}
                          >
                            {savingTag ? 'Deleting...' : 'Delete tag'}
                          </button>
                        </div>
                      </div>
                    )
                  }

                  return (
                    <div className="gm-tag-row" key={tag.id}>
                      <span className="gm-section-dot" style={{ background: tag.color }} />
                      <span className="gm-tag-row-name" style={{ color: tag.color }}>
                        {tag.name}
                      </span>
                      <span className="gm-tag-row-count">
                        {count} {count === 1 ? 'member' : 'members'}
                      </span>
                      <button
                        type="button"
                        className="task-action-btn edit"
                        onClick={() => startEditTag(tag)}
                        title="Rename or recolour"
                        aria-label={`Edit tag ${tag.name}`}
                      >
                        <EditIcon />
                      </button>
                      <button
                        type="button"
                        className="task-action-btn delete"
                        onClick={() => {
                          setGroupsError('')
                          setEditingTagId(null)
                          setConfirmDeleteTag(tag.id)
                        }}
                        title="Delete tag"
                        aria-label={`Delete tag ${tag.name}`}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}

            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={() => setIsGroupsOpen(false)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- Edit member modal ---------- */}
      {editingMember && (
        <div className="modal-backdrop" onMouseDown={closeEditMember}>
          <form
            className="modal"
            onSubmit={handleSaveMember}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button type="button" className="close-button" onClick={closeEditMember} aria-label="Close">
              <CloseIcon />
            </button>
            <span className="modal-icon teal">
              <EditIcon />
            </span>
            <h2>Edit member</h2>
            <p>
              Update the tag and crown for <strong>{editingMember.name}</strong>.
            </p>

            <label>
              Tag <span>(one per member)</span>
              <select value={editTagId} onChange={(e) => setEditTagId(e.target.value)}>
                <option value="">No tag</option>
                {tags.map((tag) => (
                  <option key={tag.id} value={tag.id}>
                    {tag.name}
                  </option>
                ))}
              </select>
            </label>
            {tags.length === 0 && (
              <p className="gm-hint">
                No tags yet. Use the Groups button to create some.
              </p>
            )}

            <div className="gm-admin-row">
              <div className="gm-admin-text">
                <strong>
                  <span className="gm-admin-icon">
                    <AdminIcon />
                  </span>
                  Crown
                </strong>
                <span>Can manage submissions, edit or delete the team room, and edit everyone's tags.</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={editIsCrown}
                className={`gm-switch ${editIsCrown ? 'on' : ''}`}
                onClick={handleCrownToggle}
                aria-label="Toggle crown (admin privileges)"
              >
                <span />
              </button>
            </div>

            {memberError && (
              <div className="error-banner" style={{ marginTop: 12, marginBottom: 0 }}>
                {memberError}
              </div>
            )}

            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={closeEditMember}>
                Cancel
              </button>
              <button type="submit" className="primary-button" disabled={savingMember}>
                {savingMember ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ---------- No access popup ---------- */}
      {noAccess && (
        <div className="modal-backdrop" onMouseDown={() => setNoAccess(false)}>
          <div
            className="modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="no-access-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="close-button"
              onClick={() => setNoAccess(false)}
              aria-label="Close"
            >
              <CloseIcon />
            </button>
            <span className="modal-icon">
              <AdminIcon />
            </span>
            <h2 id="no-access-title">No access</h2>
            <p>{NO_ACCESS_TEXT}</p>
            <div className="modal-actions">
              <button type="button" className="primary-button" onClick={() => setNoAccess(false)}>
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}