/* Host email Approve / Reject links. Real calls: backend/app/modules/visits/host_actions_router.py. The link is the credential. */
import { USE_MOCK, http } from './http'

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

/** POST /api/host-actions/preview -> request summary (nothing is decided by opening the link). */
export async function previewAction(token) {
  if (USE_MOCK) {
    await wait(300)
    return {
      requestId: 'VR-2026-000123', status: 'PENDING_HOST_APPROVAL', visitType: 'NORMAL',
      visitor: { name: 'Rohan Mehta', company: 'Larsen & Toubro', mobile: '98XXXXXX21' },
      host: { id: 'h1', name: 'Priya Nair' }, location: 'Acme Head Office', building: 'Tower A', gate: null,
      date: '2026-12-03', startTime: '11:00', endTime: '12:30', purpose: 'Official meeting', remarks: null,
      goods: [], expiresAt: '2026-12-05T11:00:00Z',
    }
  }
  return http('/api/host-actions/preview', { method: 'POST', body: { token } })
}

/** POST /api/host-actions/decide -> { decision, requestId, status, message }. Reject needs remarks. */
export async function decideAction(token, decision, remarks) {
  if (USE_MOCK) {
    await wait(400)
    return { decision, requestId: 'VR-2026-000123', status: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED', message: 'Done (demo).' }
  }
  return http('/api/host-actions/decide', { method: 'POST', body: { token, decision, remarks: remarks || undefined } })
}
