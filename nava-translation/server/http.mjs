const KiB = 1024
export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function field(value, name, limit, required = true) {
  if (value == null && !required) return ''
  if (typeof value !== 'string' || (required && !value.trim())) {
    throw new HttpError(400, `Enter ${name}.`)
  }
  if (value.length > limit || value.includes('\0') || !value.isWellFormed()) {
    throw new HttpError(400, `Check ${name}. Use up to ${limit} characters.`)
  }
  return value.trim()
}

export async function readJson(req, limit = 48 * KiB) {
  if (Number(req.headers['content-length']) > limit) throw new HttpError(413, 'The upload is too large.')
  const chunks = []
  let size = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > limit) throw new HttpError(413, 'The upload is too large.')
    chunks.push(chunk)
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (body && typeof body === 'object' && !Array.isArray(body)) return body
  } catch {
    // All malformed requests get the same response, without echoing private data.
  }
  throw new HttpError(400, 'Send a valid JSON object.')
}
