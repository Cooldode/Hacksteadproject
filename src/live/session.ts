// Which neighborhood and member this device is, in live mode.

export interface LiveSession {
  groupId: string
  memberId: string
}

const KEY = 'porchlight-live-session'

export function loadSession(): LiveSession | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as LiveSession) : null
  } catch {
    return null
  }
}

export function saveSession(s: LiveSession) {
  localStorage.setItem(KEY, JSON.stringify(s))
}

export function clearSession() {
  localStorage.removeItem(KEY)
}
