/* Reception / Security API (staff session cookie). Real calls: backend/app/modules/reception/router.py. */
import { USE_MOCK, http } from './http'
import { adaptVisit } from './visitorApi'

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

/** Backend VisitOut -> flat row for the log. Adds gate times. */
export function adaptLogRow(v) {
  return { ...adaptVisit(v), checkedInAt: v.checkedInAt, checkedOutAt: v.checkedOutAt, holdReason: v.holdReason }
}

const MOCK_ROWS = [
  { id: 'VR-2026-000101', status: 'CHECKED_IN', visitorName: 'Rohan Mehta', company: 'Larsen & Toubro', host: { name: 'Priya Nair', department: 'Planning' }, location: 'Acme Head Office', purpose: 'Official meeting', date: '2026-12-02', startTime: '11:00', endTime: '12:30', checkedInAt: '2026-12-02T05:40:00Z', checkedOutAt: null },
  { id: 'VR-2026-000102', status: 'CHECKED_OUT', visitorName: 'Kavita Iyer', company: 'Siemens Mobility', host: { name: 'Anil Rao', department: 'Operations' }, location: 'North Depot', purpose: 'Site inspection', date: '2026-12-02', startTime: '09:00', endTime: '11:00', checkedInAt: '2026-12-02T03:35:00Z', checkedOutAt: '2026-12-02T05:20:00Z' },
]

/**
 * GET /api/reception/visits -> { items, total, page, pageSize }
 * @param {{date?: string, status?: string[], q?: string, page?: number, pageSize?: number}} p
 */
export async function listLog({ date = '', status = [], q = '', page = 1, pageSize = 25 } = {}) {
  if (USE_MOCK) {
    await wait(300)
    const rows = MOCK_ROWS.filter((r) => (!status.length || status.includes(r.status)) && (!q || r.visitorName.toLowerCase().includes(q.toLowerCase())))
    return { items: rows, total: rows.length, page, pageSize }
  }
  const params = new URLSearchParams()
  if (date) params.set('date', date)
  status.forEach((s) => params.append('status', s))
  if (q.trim()) params.set('q', q.trim())
  params.set('page', String(page))
  params.set('pageSize', String(pageSize))
  const r = await http(`/api/reception/visits?${params}`)
  return { ...r, items: r.items.map(adaptLogRow) }
}

function dataUrlToBlob(dataUrl) {
  const [head, b64] = dataUrl.split(',')
  const type = /data:([^;]+)/.exec(head)?.[1] ?? 'image/jpeg'
  return new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type })
}

/**
 * S3. Register a walk-in at the desk. POST /api/reception/photo then POST /api/reception/visits.
 * Host approval still applies: Security cannot approve for the host.
 * Returns { id, status, passToken } (passToken only if the location needs no host approval).
 */
export async function registerWalkIn(draft, photoDataUrl) {
  if (USE_MOCK) {
    await wait(600)
    return { id: 'VR-2026-000150', status: 'PENDING_HOST_APPROVAL', passToken: null }
  }
  let photoKey
  if (photoDataUrl) {
    const form = new FormData()
    form.append('photo', dataUrlToBlob(photoDataUrl), 'photo.jpg')
    photoKey = (await http('/api/reception/photo', { method: 'POST', form })).photoKey
  }
  const v = await http('/api/reception/visits', {
    method: 'POST',
    body: {
      visitType: 'NORMAL',
      mobile: draft.mobile,
      fullName: draft.fullName,
      email: draft.email || undefined,
      company: draft.company || undefined,
      locationId: draft.locationId,
      building: draft.building || undefined,
      gate: draft.gate || undefined,
      hostId: draft.hostId,
      purpose: draft.purpose,
      purposeOther: draft.purposeOther || undefined,
      date: draft.date,
      startTime: draft.startTime,
      endTime: draft.endTime,
      remarks: draft.remarks || undefined,
      photoKey,
    },
  })
  return { id: v.id, status: v.status, passToken: v.passToken }
}
