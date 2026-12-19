// Join codes and invite links.
//
// The server picks codes like "K7QF-M2XA-9TPC" (see the live_fixes migration).
// People may type them with spaces or lowercase, or paste the whole invite link,
// so everything here is forgiving. The server matches the same way.

/** Letters and digits only, uppercase. */
export function normalizeJoinCode(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

/** Pull a join code out of whatever was pasted: a code, or an invite link. */
export function extractJoinCode(text: string): string {
  const trimmed = text.trim()
  try {
    const url = new URL(trimmed)
    const fromLink = url.searchParams.get('join')
    if (fromLink) return fromLink.trim()
  } catch {
    // not a link
  }
  return trimmed
}

/** The code in this page's address (?join=...), if any. */
export function joinCodeFromLocation(search = typeof location === 'undefined' ? '' : location.search): string | null {
  const code = new URLSearchParams(search).get('join')
  return code && code.trim() ? code.trim() : null
}

/** Remove ?join=... from the address bar once it has been used. */
export function clearJoinCodeFromLocation(): void {
  if (typeof location === 'undefined' || typeof history === 'undefined') return
  const url = new URL(location.href)
  if (!url.searchParams.has('join')) return
  url.searchParams.delete('join')
  history.replaceState(history.state, '', url.pathname + url.search + url.hash)
}

export function inviteLink(code: string, origin = typeof location === 'undefined' ? '' : location.origin): string {
  return `${origin}/?join=${encodeURIComponent(code)}`
}
