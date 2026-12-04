/*
  One fetch wrapper for every backend call. The backend answers failures with
  { error: { code, message, details? } } (backend/app/core/errors.py), so every
  failure becomes an ApiError the pages can show.

  Set VITE_MOCK_API=true to run the whole portal on the demo data in src/mock
  (no backend needed). Anything else talks to the real FastAPI backend through
  the /api proxy in vite.config.js.
*/
export const USE_MOCK = import.meta.env.VITE_MOCK_API === 'true'

export class ApiError extends Error {
  constructor(code, message, details = null, status = 0) {
    super(message)
    this.code = code
    this.details = details
    this.status = status
  }
}

/** Dev-only staff identity for a backend running with VAMS_AUTH_MODE=dev. Never used in production builds. */
function devHeaders() {
  if (!import.meta.env.DEV) return {}
  const id = import.meta.env.VITE_DEV_USER_ID
  if (!id) return {}
  return {
    'X-Dev-User-Id': id,
    'X-Dev-User-Name': import.meta.env.VITE_DEV_USER_NAME ?? id,
    'X-Dev-Roles': import.meta.env.VITE_DEV_ROLES ?? 'host',
    'X-Dev-Locations': import.meta.env.VITE_DEV_LOCATIONS ?? '',
  }
}

/**
 * @param {string} path  e.g. '/api/locations'
 * @param {{method?: string, token?: string, body?: object, form?: FormData, query?: Record<string, string|undefined>}} [opts]
 *   token: the visitor token (sent as X-Visitor-Token). Without it the staff session cookie is used.
 */
export async function http(path, { method = 'GET', token, body, form, query } = {}) {
  const qs = query
    ? Object.entries(query).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')
    : ''
  const headers = { Accept: 'application/json', ...(token ? { 'X-Visitor-Token': token } : devHeaders()) }
  if (body) headers['Content-Type'] = 'application/json'

  let res
  try {
    res = await fetch(qs ? `${path}?${qs}` : path, {
      method,
      headers,
      credentials: 'include',
      body: form ?? (body ? JSON.stringify(body) : undefined),
    })
  } catch {
    throw new ApiError('NETWORK', 'We could not reach the server. Check your connection and try again.')
  }
  if (res.status === 204) return null
  let data = null
  try { data = await res.json() } catch { /* not JSON */ }
  if (!res.ok) {
    const e = data?.error
    if (e) throw new ApiError(e.code, e.message, e.details ?? null, res.status)
    throw new ApiError(res.status === 401 ? 'UNAUTHENTICATED' : 'HTTP_ERROR', 'Something went wrong. Please try again.', null, res.status)
  }
  return data
}
