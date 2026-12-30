export async function api(path, body, method = body === undefined ? 'GET' : 'POST') {
  const res = await fetch('/api' + path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json()
  if (!res.ok) {
    if (res.status === 401 && path !== '/signin') window.dispatchEvent(new Event('sessionexpired'))
    throw Object.assign(new Error(data.error || 'Please try again.'), { status: res.status })
  }
  return data
}
