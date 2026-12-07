export const CHAT_EMOJIS = [
  '👍', '👏', '🎉', '🔥', '❤️', '😂',
  '😮', '🤔', '👀', '✅', '🚀', '💡',
  '📌', '⏰', '📝', '💻', '📊', '🙏',
  '✨', '🙌', '💯', '😅', '🎯', '⚡',
]

export const CHAT_STICKERS = [
  { id: 'great_job', emoji: '🎉', label: 'Great Job!', bg: '#e6f7ee', border: '#a7e2c3', color: '#1b7a4b' },
  { id: 'on_it', emoji: '💪', label: 'On It!', bg: '#eef4ff', border: '#c2d6fb', color: '#2b50b2' },
  { id: 'ship_it', emoji: '🚀', label: 'Ship It!', bg: '#f2efff', border: '#d2c9fa', color: '#5847c2' },
  { id: 'need_help', emoji: '🆘', label: 'Need Help', bg: '#fbece8', border: '#f2c1b6', color: '#b54d38' },
  { id: 'approved', emoji: '✅', label: 'Approved', bg: '#e8f7f3', border: '#b3e3d6', color: '#1f7a6c' },
  { id: 'coffee_break', emoji: '☕', label: 'Coffee Break', bg: '#fff4e4', border: '#f4d3a1', color: '#9f5b16' },
  { id: 'deadline_alert', emoji: '⏰', label: 'Deadline Alert', bg: '#fff0db', border: '#f4c78a', color: '#b36212' },
  { id: 'big_brain', emoji: '🧠', label: 'Big Brain', bg: '#fceef5', border: '#f2c4dc', color: '#a83c72' },
]

const STICKER_MAP = new Map(CHAT_STICKERS.map((s) => [s.id, s]))

export function parseSticker(content) {
  const raw = String(content || '').trim()

  for (const prefix of ['[giphy:', '[giphy-sticker:']) {
    if (raw.startsWith(prefix) && raw.endsWith(']')) {
      const inner = raw.slice(prefix.length, -1)
      const pipeIdx = inner.indexOf('|')
      const encodedUrl = pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner
      const encodedTitle = pipeIdx >= 0 ? inner.slice(pipeIdx + 1) : ''
      try {
        const url = decodeURIComponent(encodedUrl)
        const title = decodeURIComponent(encodedTitle) || 'GIF'
        if (url) {
          return {
            type: 'giphy',
            url,
            title,
            label: title,
          }
        }
      } catch {
        return null
      }
    }
  }

  if (raw.startsWith('[sticker:') && raw.endsWith(']')) {
    const id = raw.slice('[sticker:'.length, -1)
    const found = (CHAT_STICKERS || []).find((s) => s.id === id)
    return found ? { type: 'preset', ...found } : null
  }

  return null
}

export function formatMessageForDisplay(content) {
  const sticker = parseSticker(content)
  if (sticker) return `${sticker.emoji} ${sticker.label}`
  return String(content || '')
}

export function getLocalDateKey(isoString) {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return 'unknown'
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function formatChatDateLabel(isoString, now = new Date()) {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''

  const key = getLocalDateKey(isoString)
  const todayKey = getLocalDateKey(now.toISOString())
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const yesterdayKey = getLocalDateKey(yesterday.toISOString())

  if (key === todayKey) return 'Today'
  if (key === yesterdayKey) return 'Yesterday'

  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  })
}

function editDistance(a, b) {
  const m = a.length
  const n = b.length
  if (Math.abs(m - n) > 2) return 99
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0))
  for (let i = 0; i <= m; i++) dp[i][0] = i
  for (let j = 0; j <= n; j++) dp[0][j] = j
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost)
    }
  }
  return dp[m][n]
}

function isSubsequence(needle, haystack) {
  let i = 0
  for (let j = 0; j < haystack.length && i < needle.length; j++) {
    if (needle[i] === haystack[j]) i++
  }
  return i === needle.length
}

function scoreTokenAgainstText(token, haystack, words) {
  if (!token) return 0
  if (haystack.includes(token)) {
    return 100 + Math.min(token.length * 4, 30)
  }

  let best = 0
  const maxDist = token.length >= 6 ? 2 : token.length >= 3 ? 1 : 0
  if (maxDist > 0) {
    for (const word of words) {
      if (word.startsWith(token.slice(0, 2)) || Math.abs(word.length - token.length) <= maxDist) {
        const dist = editDistance(token, word)
        if (dist <= maxDist) {
          best = Math.max(best, 75 - dist * 18)
        }
      }
    }
  }

  if (best === 0 && token.length >= 3 && isSubsequence(token, haystack)) {
    best = 42
  }
  return best
}

export function fuzzySearchMessages(messages, rawQuery) {
  const query = String(rawQuery || '').trim().toLowerCase()
  if (!query) return []

  const tokens = query.split(/\s+/).filter(Boolean)
  const results = []

  for (const msg of messages || []) {
    const body = formatMessageForDisplay(msg.content)
    const haystack = `${msg.sender_name || ''} ${body}`.toLowerCase()
    const words = haystack.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean)

    if (haystack.includes(query)) {
      results.push({ msg, body, score: 160 })
      continue
    }

    let totalScore = 0
    let allMatched = true
    for (const token of tokens) {
      const score = scoreTokenAgainstText(token, haystack, words)
      if (score === 0) {
        allMatched = false
        break
      }
      totalScore += score
    }

    if (allMatched && totalScore > 0) {
      results.push({ msg, body, score: totalScore })
    }
  }

  return results.sort((a, b) => b.score - a.score)
}

// Member colour coding for the chatroom: each member gets a fixed colour pair.
export const MEMBER_COLORS = [
  { fg: '#1b6b5e', bg: '#dff3ee', border: '#a9dccf' }, // teal
  { fg: '#a8472f', bg: '#fde8e1', border: '#f2bfae' }, // coral
  { fg: '#3a54b4', bg: '#e6ecff', border: '#bccaf7' }, // blue
  { fg: '#8a4fb5', bg: '#f1e6fb', border: '#d9bff0' }, // purple
  { fg: '#a2650f', bg: '#fff0d6', border: '#f0cf93' }, // amber
  { fg: '#b0386a', bg: '#fde6ef', border: '#f2b9d0' }, // pink
  { fg: '#3f7a1f', bg: '#e8f5dc', border: '#bfe0a3' }, // green
  { fg: '#1d6f95', bg: '#def2fb', border: '#a8d8ee' }, // sky
  { fg: '#7a5a2b', bg: '#f3eadb', border: '#dcc7a2' }, // brown
  { fg: '#5b5fa8', bg: '#e9e9f8', border: '#c8c9ea' }, // indigo
]

export function fallbackMemberColor(key) {
  const str = String(key || '')
  let hash = 0
  for (let i = 0; i < str.length; i += 1) hash = (hash * 31 + str.charCodeAt(i)) >>> 0
  return MEMBER_COLORS[hash % MEMBER_COLORS.length]
}
