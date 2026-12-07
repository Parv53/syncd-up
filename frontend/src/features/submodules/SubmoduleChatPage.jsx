import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '@/shared/api.js'
import { useAuth } from '@/shared/AuthContext.jsx'
import AppShell from '@/shared/AppShell.jsx'
import { formatChatDateLabel, getLocalDateKey, parseSticker } from './chatUtils.js'

export default function SubmoduleChatPage() {
  const { assignmentId, submoduleId } = useParams()
  const navigate = useNavigate()
  const { profile } = useAuth()

  const [submodule, setSubmodule] = useState(null)
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const bottomRef = useRef(null)

  const loadMessages = async () => {
    try {
      const data = await api(`/submodules/${submoduleId}/messages`)
      setSubmodule(data.submodule)
      setMessages(data.messages || [])
    } catch (err) {
      console.error(err)
    }
  }

  useEffect(() => {
    loadMessages()
    const timer = window.setInterval(loadMessages, 5000)
    return () => window.clearInterval(timer)
  }, [submoduleId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  const sendMessage = async (e) => {
    e.preventDefault()
    if (!draft.trim() || sending) return
    setSending(true)
    try {
      const { message } = await api(`/submodules/${submoduleId}/messages`, {
        method: 'POST',
        body: { content: draft.trim() },
      })
      setMessages((prev) => [...prev, message])
      setDraft('')
    } catch (err) {
      console.error(err)
    } finally {
      setSending(false)
    }
  }

  return (
    <AppShell activeNavOverride="assignments">
      <section className="room-view">
        <button
          className="back-button"
          style={{ marginBottom: 22 }}
          onClick={() => navigate(`/assignments/${assignmentId}`)}
        >
          <span>←</span> Back to team room
        </button>

        <div className="chat-layout">
          <div className="chat-header">
            <div>
              <div className="eyebrow" style={{ marginBottom: 4 }}>
                Submodule chat
              </div>
              <h2 style={{ fontFamily: 'Manrope, sans-serif', fontSize: 19, color: '#1b292d' }}>
                # {submodule?.name || 'Discussion'}
              </h2>
              {submodule?.description && (
                <p style={{ fontSize: 12, color: '#7c8987', marginTop: 2 }}>{submodule.description}</p>
              )}
            </div>
          </div>

          <div className="chat-messages">
            {messages.length === 0 ? (
              <div className="empty-state" style={{ margin: 'auto' }}>
                No messages in this channel yet. Start the conversation below!
              </div>
            ) : (
              (() => {
                let lastDateKey = null
                return messages.map((msg) => {
                  const isMine =
                    msg.sender_id === profile?.id || msg.sender_name === profile?.full_name
                  const timeStr = new Date(msg.created_at).toLocaleTimeString([], {
                    hour: 'numeric',
                    minute: '2-digit',
                  })
                  const dateKey = getLocalDateKey(msg.created_at)
                  const showDateDivider = dateKey !== lastDateKey
                  lastDateKey = dateKey
                  const sticker = parseSticker(msg.content)

                  return (
                    <div key={msg.id} className="chat-message-group">
                      {showDateDivider && (
                        <div className="chat-date-divider" role="separator">
                          <span>{formatChatDateLabel(msg.created_at)}</span>
                        </div>
                      )}
                      <div className={`chat-bubble-row ${isMine ? 'mine' : ''}`}>
                        <div className="chat-avatar">{msg.sender_initials || 'TM'}</div>
                        <div>
                          <div className="chat-meta">
                            <strong>{isMine ? 'You' : msg.sender_name}</strong>
                            <span>{timeStr}</span>
                          </div>
                          {sticker ? (
                            <div
                              className="chat-sticker-card"
                              style={{
                                background: sticker.bg,
                                borderColor: sticker.border,
                                color: sticker.color,
                              }}
                            >
                              <span className="chat-sticker-emoji">{sticker.emoji}</span>
                              <span className="chat-sticker-label">{sticker.label}</span>
                            </div>
                          ) : (
                            <div className="chat-bubble">{msg.content}</div>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })
              })()
            )}
            <div ref={bottomRef} />
          </div>

          <form className="chat-composer" onSubmit={sendMessage}>
            <input
              placeholder={`Message #${submodule?.name || 'channel'}...`}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button type="submit" className="primary-button" disabled={sending || !draft.trim()}>
              {sending ? 'Sending...' : 'Send'}
            </button>
          </form>
        </div>
      </section>
    </AppShell>
  )
}
