/*
  Host portal API. Same function names as src/mock/hostApi.js; pages import from
  here. Real calls: backend/app/modules/host/router.py (staff session cookie).

  Not on the backend yet (so the real build shows a clear message instead):
  host cancel, host reschedule, alert settings, and the approval history list.
*/
import * as mock from '@/mock/hostApi'
import { REJECTION_CODES } from '@/mock/host'
import { ApiError, USE_MOCK, http } from './http'

export const FOLLOW_UP_AFTER_MIN = mock.FOLLOW_UP_AFTER_MIN
export const FILTERS = mock.FILTERS
export const canChangeVisit = mock.canChangeVisit
export const getAlertSettings = mock.getAlertSettings
export const saveAlertSettings = mock.saveAlertSettings

const pad = (n) => String(n).padStart(2, '0')
const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Backend HostVisitOut -> the shape the host pages use (from/to, derived flags). */
export function adaptRequest(v, now = Date.now()) {
  const start = new Date(`${v.date}T${v.startTime}:00`).getTime()
  const end = new Date(`${v.date}T${v.endTime}:00`).getTime()
  const waitingMin = Math.max(0, Math.round((now - new Date(v.createdAt).getTime()) / 60_000))
  const code = v.rejection ? /^(REJ-\d+)/.exec(v.rejection.remarks ?? '')?.[1] ?? v.rejection.code : null
  return {
    id: v.id,
    status: v.status,
    hostDecision: v.hostDecision ?? null,
    visitor: { name: v.visitor.name, company: v.visitor.company ?? '', mobile: v.visitor.mobile },
    purpose: v.purpose,
    location: v.location,
    date: v.date,
    from: v.startTime,
    to: v.endTime,
    remarks: v.remarks ?? '',
    submittedAt: v.createdAt,
    passId: v.passId,
    rejection: v.rejection ? { code, remarks: (v.rejection.remarks ?? '').replace(/^REJ-\d+[^:]*:?\s*/, '') } : null,
    history: [
      { at: v.createdAt, actor: v.visitor.name, role: 'Visitor', from: null, to: 'PENDING_HOST_APPROVAL', note: 'Request submitted' },
      ...(v.statusChangedAt !== v.createdAt
        ? [{ at: v.statusChangedAt, actor: '', role: '', from: null, to: v.status, note: '' }]
        : []),
    ],
    isToday: v.date === todayIso(),
    hasStarted: now >= start,
    isOverdue: v.status === 'CHECKED_IN' && now > end,
    waitingMin,
    needsFollowUp: v.status === 'PENDING_HOST_APPROVAL' && waitingMin >= FOLLOW_UP_AFTER_MIN,
  }
}

const notYet = (what) => Promise.reject(new ApiError('NOT_AVAILABLE', `${what} is not available yet. Ask reception to help.`))

const real = {
  getSummary: () => http('/api/host/summary'),
  async listRequests({ view, filter = 'all', q = '', from = '', to = '' }) {
    if (view === 'today') {
      const r = await http('/api/host/visits', { query: { view: 'visits', filter: 'all', from: todayIso(), to: todayIso() } })
      return r.items
        .filter((v) => v.status !== 'REJECTED' && v.status !== 'PENDING_HOST_APPROVAL')
        .map((v) => adaptRequest(v))
        .sort((a, b) => a.from.localeCompare(b.from))
    }
    const r = await http('/api/host/visits', { query: { view, filter, q: q.trim(), from, to } })
    return r.items.map((v) => adaptRequest(v))
  },
  async getRequest(id) {
    return adaptRequest(await http(`/api/host/visits/${encodeURIComponent(id)}`))
  },
  async approveRequest(id) {
    return adaptRequest(await http(`/api/host/visits/${encodeURIComponent(id)}/approve`, { method: 'POST', body: {} }))
  },
  async rejectRequest(id, { code, remarks = '' }) {
    const label = mockCodeLabel(code)
    if (!label) throw new ApiError('VALIDATION_ERROR', 'Choose a rejection reason.')
    const text = `${code} ${label}${remarks.trim() ? `: ${remarks.trim()}` : ''}`
    return adaptRequest(await http(`/api/host/visits/${encodeURIComponent(id)}/reject`, { method: 'POST', body: { remarks: text } }))
  },
  cancelVisit: () => notYet('Cancelling a visit from here'),
  rescheduleVisit: () => notYet('Rescheduling a visit from here'),
}

const mockCodeLabel = (code) => REJECTION_CODES.find((c) => c.code === code)?.label

const api = USE_MOCK ? mock : real

export const getSummary = api.getSummary
export const listRequests = api.listRequests
export const getRequest = api.getRequest
export const approveRequest = api.approveRequest
export const rejectRequest = api.rejectRequest
export const cancelVisit = api.cancelVisit
export const rescheduleVisit = api.rescheduleVisit
