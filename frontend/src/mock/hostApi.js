/*
  MOCK host API. Every function returns a Promise shaped like the planned
  FastAPI response, so pages won't change when this is swapped for fetch().

  Planned endpoints:
    GET  /api/host/summary
    GET  /api/host/requests?view=approvals|visits&filter=&q=&from=&to=
    GET  /api/host/requests/{id}
    POST /api/host/requests/{id}/approve
    POST /api/host/requests/{id}/reject      { code, remarks, internalRemarks }
    POST /api/host/requests/{id}/cancel      { reason }
    POST /api/host/requests/{id}/reschedule  { date, from, to, reason }
    GET  /api/host/alert-settings
    PUT  /api/host/alert-settings            { checkedIn, overdue }

  The real backend re-checks that the signed-in host is the assigned approver
  and that the request is still in the right state. [Doc] 20. The mock does
  the state check too, so the UI handles a "someone already acted" error.
*/
import { validateSchedule } from '@/lib/schedule'
import { HOST_NAME, LOCATION_POLICY_ID, REJECTION_CODES, REMARKS_REQUIRED_CODE, seedHostRequests } from './host'
import { policyFor } from './visitor'

let requests = seedHostRequests()
const LATENCY_MS = 250
const SETTINGS_KEY = 'vms.host.alertSettings'

const delay = (value) => new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), LATENCY_MS))
const fail = (message) =>
  new Promise((_, reject) => setTimeout(() => reject(new Error(message)), LATENCY_MS))

const pad = (n) => String(n).padStart(2, '0')
const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const toDate = (date, time) => new Date(`${date}T${time}:00`)

/** ASSUMPTION (Q3): a pending request is flagged for reception follow-up after 2 hours. */
export const FOLLOW_UP_AFTER_MIN = 120

/** Derived flags the list and detail views need. */
function decorate(r) {
  const now = Date.now()
  const start = toDate(r.date, r.from).getTime()
  const end = toDate(r.date, r.to).getTime()
  const waitingMin = Math.round((now - new Date(r.submittedAt).getTime()) / 60_000)
  return {
    ...r,
    isToday: r.date === todayIso(),
    hasStarted: now >= start,
    isOverdue: r.status === 'CHECKED_IN' && now > end,
    waitingMin,
    needsFollowUp: r.status === 'PENDING_HOST_APPROVAL' && waitingMin >= FOLLOW_UP_AFTER_MIN,
  }
}

function addHistory(r, from, to, note) {
  r.history.push({ at: new Date().toISOString(), actor: HOST_NAME, role: 'Host', from, to, note })
}

const newPassId = () => `PASS-${Math.floor(10000 + Math.random() * 89999)}`

/* ---------------------------------------------------------------- reads -- */

export function getSummary() {
  const all = requests.map(decorate)
  return delay({
    pending: all.filter((r) => r.status === 'PENDING_HOST_APPROVAL').length,
    expectedToday: all.filter((r) => r.isToday && r.status === 'APPROVED').length,
    insideNow: all.filter((r) => r.status === 'CHECKED_IN').length,
    overdueOrNoShow: all.filter((r) => r.isOverdue || (r.isToday && r.status === 'NO_SHOW')).length,
  })
}

const APPROVAL_FILTERS = {
  pending: (r) => r.status === 'PENDING_HOST_APPROVAL',
  approved: (r) => r.hostDecision === 'approved',
  rejected: (r) => r.hostDecision === 'rejected',
  all: () => true,
}

const VISIT_FILTERS = {
  upcoming: (r) => r.status === 'APPROVED' && !r.hasStarted,
  inside: (r) => r.status === 'CHECKED_IN',
  completed: (r) => r.status === 'CHECKED_OUT',
  cancelled: (r) => r.status === 'CANCELLED',
  expired: (r) => r.status === 'EXPIRED',
  no_show: (r) => r.status === 'NO_SHOW',
  all: () => true,
}

export const FILTERS = { approvals: APPROVAL_FILTERS, visits: VISIT_FILTERS }

/**
 * @param {{view: 'approvals'|'visits'|'today', filter?: string, q?: string, from?: string, to?: string}} params
 */
export function listRequests({ view, filter = 'all', q = '', from = '', to = '' }) {
  let rows = requests.map(decorate)

  if (view === 'today') {
    rows = rows
      .filter((r) => r.isToday && r.status !== 'REJECTED' && r.status !== 'PENDING_HOST_APPROVAL')
      .sort((a, b) => a.from.localeCompare(b.from))
    return delay(rows)
  }

  const test = FILTERS[view]?.[filter] ?? (() => true)
  rows = rows.filter(test)

  const needle = q.trim().toLowerCase()
  if (needle) {
    rows = rows.filter(
      (r) =>
        r.id.toLowerCase().includes(needle) ||
        r.visitor.name.toLowerCase().includes(needle) ||
        r.visitor.company.toLowerCase().includes(needle),
    )
  }
  if (from) rows = rows.filter((r) => r.date >= from)
  if (to) rows = rows.filter((r) => r.date <= to)

  // Pending: oldest request first, so nobody waits longest. Everything else: newest visit first.
  if (view === 'approvals' && filter === 'pending') {
    rows.sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))
  } else {
    rows.sort((a, b) => `${b.date}${b.from}`.localeCompare(`${a.date}${a.from}`))
  }
  return delay(rows)
}

export function getRequest(id) {
  const r = requests.find((x) => x.id === id)
  return r ? delay(decorate(r)) : fail(`Request ${id} was not found, or it isn't assigned to you.`)
}

/* --------------------------------------------------------------- writes -- */

function findForWrite(id) {
  const r = requests.find((x) => x.id === id)
  if (!r) throw new Error(`Request ${id} was not found, or it isn't assigned to you.`)
  return r
}

/** Approve. Goes to security when the location policy needs it, otherwise a pass is issued. [Doc] 5, 15 */
export function approveRequest(id) {
  try {
    const r = findForWrite(id)
    if (r.status !== 'PENDING_HOST_APPROVAL') return fail('This request has already been decided. The list has been refreshed.')
    addHistory(r, r.status, 'APPROVED', 'Approved; pass sent by email')
    r.status = 'APPROVED'
    r.hostDecision = 'approved'
    r.passId = newPassId()
    return delay(decorate(r))
  } catch (e) {
    return fail(e.message)
  }
}

/** Reject with a reason code. REJ-15 needs remarks. The request stays in history. [Doc] 5, 16 */
export function rejectRequest(id, { code, remarks = '', internalRemarks = '' }) {
  try {
    const r = findForWrite(id)
    if (r.status !== 'PENDING_HOST_APPROVAL') return fail('This request has already been decided. The list has been refreshed.')
    const reason = REJECTION_CODES.find((c) => c.code === code)
    if (!reason) return fail('Choose a rejection reason.')
    if (code === REMARKS_REQUIRED_CODE && !remarks.trim()) return fail('Remarks are required for "Other".')
    addHistory(r, r.status, 'REJECTED', `${reason.code} ${reason.label}`)
    r.status = 'REJECTED'
    r.hostDecision = 'rejected'
    r.rejection = { code, remarks: remarks.trim(), internalRemarks: internalRemarks.trim() }
    return delay(decorate(r))
  } catch (e) {
    return fail(e.message)
  }
}

/** Can this visit still be cancelled or rescheduled? Only before it starts. [Doc] UC-07, 25.9 */
export function canChangeVisit(r) {
  return r.status === 'APPROVED' && !r.hasStarted
}

/** ASSUMPTION (Q7): hosts may cancel an approved visit with a reason; the pass is revoked. */
export function cancelVisit(id, { reason }) {
  try {
    const r = decorate(findForWrite(id))
    if (!canChangeVisit(r)) return fail('This visit has already started or closed, so it can no longer be cancelled.')
    if (!reason?.trim()) return fail('Give a reason for cancelling.')
    const raw = findForWrite(id)
    addHistory(raw, raw.status, 'CANCELLED', `Cancelled: ${reason.trim()}${raw.passId ? '. Pass revoked' : ''}`)
    raw.status = 'CANCELLED'
    raw.cancelReason = reason.trim()
    raw.passId = null // revoked: a cancelled visit must not show a current pass (doc 11)
    return delay(decorate(raw))
  } catch (e) {
    return fail(e.message)
  }
}

/**
 * Reschedule: the old pass is revoked and approval re-runs for the new time. [Doc] UC-07, 25.9
 * ASSUMPTION: the host's own reschedule counts as the host's approval, so the request goes
 * straight to security (when needed) or to a new pass, instead of back to the same host.
 */
export function rescheduleVisit(id, { date, from, to, reason }) {
  try {
    const r = decorate(findForWrite(id))
    if (!canChangeVisit(r)) return fail('This visit has already started or closed, so it can no longer be rescheduled.')
    if (!date || !from || !to) return fail('Choose the new date and time.')
    if (to <= from) return fail('The end time must be after the start time.')
    if (toDate(date, from).getTime() <= Date.now()) return fail('The new time must be in the future.')
    if (!reason?.trim()) return fail('Give a reason for rescheduling.')
    const raw = findForWrite(id)
    // Location policy: visiting hours, booking window, lead time, maximum duration (doc 11, 24.9).
    const policy = policyFor(LOCATION_POLICY_ID[raw.location])
    const problem = Object.values(validateSchedule({ date, startTime: from, endTime: to }, policy))[0]
    if (problem) return fail(problem)
    const next = 'APPROVED'
    const oldPass = raw.passId
    addHistory(
      raw, raw.status, next,
      `Rescheduled to ${date} ${from}–${to}: ${reason.trim()}${oldPass ? `. Pass ${oldPass} revoked` : ''}`,
    )
    Object.assign(raw, { date, from, to, status: next, passId: next === 'APPROVED' ? newPassId() : null })
    return delay(decorate(raw))
  } catch (e) {
    return fail(e.message)
  }
}

/* ----------------------------------------------------------- settings -- */

const DEFAULT_SETTINGS = { checkedIn: true, overdue: true }

export function getAlertSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    return delay(raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS)
  } catch {
    return delay(DEFAULT_SETTINGS)
  }
}

export function saveAlertSettings(settings) {
  const value = { checkedIn: !!settings.checkedIn, overdue: !!settings.overdue }
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(value)) } catch { /* private mode: keep for this session only */ }
  return delay(value)
}

/** Test helper: put the mock data back to its starting state. */
export function resetMockHostData() {
  requests = seedHostRequests()
}
