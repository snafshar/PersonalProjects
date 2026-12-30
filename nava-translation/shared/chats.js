// Canonicalize messaging destinations on both write and read, including older settings.
export function chatUrl(platform, input) {
  if (typeof input !== 'string' || input.length > 2048 || !input.trim()) return ''
  const raw = input.trim()
  if (/[\x00-\x1f\\]/.test(raw)) return ''
  let url
  if (/^https:\/\//i.test(raw)) {
    try {
      url = new URL(raw)
    } catch {
      return ''
    }
    if (url.port || url.username || url.password) return ''
  }
  const host = url?.hostname.replace(/^www\./, '')
  if (platform === 'whatsapp') {
    let phone = raw
    if (url) {
      if (host === 'wa.me') phone = url.pathname.slice(1).replace(/\/$/, '')
      else if (host === 'api.whatsapp.com' && /^\/send\/?$/.test(url.pathname))
        phone = url.searchParams.get('phone') || ''
      else return ''
    }
    const digits = phone
      .replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) % 16))
      .replace(/[ ()-]/g, '')
      .replace(/^\+/, '')
    return /^[1-9]\d{6,14}$/.test(digits) ? 'https://wa.me/' + digits : ''
  }
  if (platform !== 'telegram' || (url && !['t.me', 'telegram.me'].includes(host))) return ''
  const handle = url ? url.pathname.slice(1).replace(/\/$/, '') : raw.replace(/^@/, '')
  if (
    !/^[A-Za-z][A-Za-z0-9_]{2,31}$/.test(handle) ||
    /^(share|joinchat|addstickers|proxy|login|confirmphone|socks|iv|invoice|addtheme|setlanguage|contact|boost|giftcode|addlist|addemoji|msg_url|resolve|msg|privatepost|attach|settings|premium_offer)$/i.test(
      handle,
    )
  )
    return ''
  return 'https://t.me/' + handle
}
