/*
  MOCK gate API for the Security front page. Every function returns a Promise
  shaped like the planned FastAPI response, so the page won't change when this
  is swapped for fetch().

  Planned endpoints (names are proposals until BACKEND builds them):
    GET  /api/gate/context                     -> gate, location, guard on duty
    GET  /api/gate/summary                     -> counters for this location, today
    GET  /api/gate/visits?list=arriving|on_hold|inside
    POST /api/gate/scan        { token }       -> visit + backend verdict (approved? right location? in time?)
    GET  /api/gate/visits/{id}                 -> same shape as scan, for opening from a list
    POST /api/gate/visits/{id}/check-in        { identityConfirmed, goodsChecked: [itemId] }
    POST /api/gate/visits/{id}/check-out       { goodsChecked: [itemId] }
    POST /api/gate/visits/{id}/hold            { reason: IDENTITY_REVIEW|GOODS_MISMATCH, remarks }

  The QR is a signed pass token. Only the backend verifies it and decides
  whether the visit is approved; the UI only shows that verdict. The backend
  also writes every check-in, check-out and hold to the audit log.
*/
import { GATE, HOLD_REASONS, seedGateVisits } from './gate'

let visits = seedGateVisits()
const LATENCY_MS = 250

const delay = (value) => new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), LATENCY_MS))
const fail = (message) => new Promise((_, reject) => setTimeout(() => reject(new Error(message)), LATENCY_MS))
const now = () => Date.now()

/** ASSUMPTION (mock only): entry allowed from 30 min before the visit window. The real rule is the location policy, checked by the backend. */
const EARLY_ENTRY_MIN = 30

const STATUS_LABEL = {
  PENDING_HOST_APPROVAL: 'Waiting for host approval',
  PENDING_SECURITY_APPROVAL: 'Old status (no longer used)',
  APPROVED: 'Approved',
  PASS_ISSUED: 'Approved',
  CHECKED_IN: 'Checked in',
  CHECKED_OUT: 'Checked out',
  ON_HOLD: 'On hold',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
}

/**
 * The backend's verdict for a visit at this gate.
 * mode: ENTRY (may check in), EXIT (may check out) or BLOCKED (do not allow).
 */
function verdict(v) {
  const start = new Date(v.startsAt).getTime()
  const end = new Date(v.endsAt).getTime()
  const base = { visit: v, statusLabel: STATUS_LABEL[v.status] ?? v.status, holdReasonLabel: v.holdReason ? HOLD_REASONS[v.holdReason] : null }

  if (v.status === 'CHECKED_IN') {
    return { ...base, mode: 'EXIT', approved: { ok: true, detail: 'Visitor is inside. Scan again at exit to check out.' } }
  }
  if (v.status === 'CHECKED_OUT') {
    return { ...base, mode: 'BLOCKED', approved: { ok: false, detail: 'Pass already used. Passes are single entry.' } }
  }
  if (v.status === 'ON_HOLD') {
    return { ...base, mode: 'BLOCKED', approved: { ok: false, detail: `On hold: ${base.holdReasonLabel}.` } }
  }
  if (v.status !== 'APPROVED' && v.status !== 'PASS_ISSUED') {
    return { ...base, mode: 'BLOCKED', approved: { ok: false, detail: `${base.statusLabel}. Do not allow entry.` } }
  }
  if (now() < start - EARLY_ENTRY_MIN * 60_000) {
    return { ...base, mode: 'BLOCKED', approved: { ok: false, detail: `Too early. Visit window is ${v.from}–${v.to}.` } }
  }
  if (now() > end) {
    return { ...base, mode: 'BLOCKED', approved: { ok: false, detail: `Visit window ${v.from}–${v.to} has ended.` } }
  }
  return { ...base, mode: 'ENTRY', approved: { ok: true, detail: `Approved by host for ${GATE.location}, ${v.from}–${v.to}.` } }
}

const find = (id) => visits.find((v) => v.id === id)

export function getGateContext(guardName) {
  return delay({ ...GATE, guard: guardName })
}

export function getGateSummary() {
  const count = (fn) => visits.filter(fn).length
  return delay({
    expectedToday: count((v) => ['APPROVED', 'PASS_ISSUED', 'PENDING_HOST_APPROVAL'].includes(v.status)),
    insideNow: count((v) => v.status === 'CHECKED_IN'),
    onHold: count((v) => v.status === 'ON_HOLD'),
    withGoodsToday: count((v) => v.goods.length > 0),
    checkedOutToday: count((v) => v.status === 'CHECKED_OUT'),
  })
}

/** list: arriving (approved, starting within 3 hours), on_hold, inside. */
export function listGateVisits(list) {
  const horizon = now() + 3 * 60 * 60_000
  const pick = {
    arriving: (v) => ['APPROVED', 'PASS_ISSUED'].includes(v.status) && new Date(v.startsAt).getTime() <= horizon,
    on_hold: (v) => v.status === 'ON_HOLD',
    inside: (v) => v.status === 'CHECKED_IN',
  }[list]
  const rows = visits
    .filter(pick)
    .map((v) => ({ ...v, overstay: v.status === 'CHECKED_IN' && new Date(v.endsAt).getTime() < now() }))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  return delay(rows)
}

export function scanPass(token) {
  const v = visits.find((x) => x.token === token.trim())
  if (!v) return fail('Pass not recognised. Do not allow entry.')
  return delay(verdict(v))
}

export function getGateVisit(id) {
  const v = find(id)
  return v ? delay(verdict(v)) : fail('Visit not found.')
}

function goodsAllChecked(v, goodsChecked) {
  return v.goods.every((g) => goodsChecked.includes(g.id))
}

export function checkIn(id, { identityConfirmed, goodsChecked = [] }) {
  const v = find(id)
  if (!v) return fail('Visit not found.')
  if (verdict(v).mode !== 'ENTRY') return fail('This visit can no longer be checked in. Scan the pass again.')
  if (!identityConfirmed) return fail('Confirm it is the same person before check-in.')
  if (!goodsAllChecked(v, goodsChecked)) return fail('Tick every declared item, or put the visit on hold for a goods mismatch.')
  Object.assign(v, { status: 'CHECKED_IN', checkedInAt: new Date().toISOString() })
  return delay(verdict(v))
}

export function checkOut(id, { goodsChecked = [] }) {
  const v = find(id)
  if (!v) return fail('Visit not found.')
  if (v.status !== 'CHECKED_IN') return fail('This visitor is not checked in.')
  if (!goodsAllChecked(v, goodsChecked)) return fail('Tick every item going out, or put the visit on hold for a goods mismatch.')
  Object.assign(v, { status: 'CHECKED_OUT', checkedOutAt: new Date().toISOString() })
  return delay(verdict(v))
}

export function putOnHold(id, { reason, remarks }) {
  const v = find(id)
  if (!v) return fail('Visit not found.')
  if (!HOLD_REASONS[reason]) return fail('Choose a hold reason.')
  if (!remarks?.trim()) return fail('Remarks are required for a hold.')
  if (!['APPROVED', 'PASS_ISSUED', 'CHECKED_IN'].includes(v.status)) return fail('This visit cannot be put on hold now.')
  Object.assign(v, { status: 'ON_HOLD', holdReason: reason, holdRemarks: remarks.trim(), heldAt: new Date().toISOString() })
  return delay(verdict(v))
}

/** Mock tokens, so the page can be tried without a scanner. Dev only. */
export const DEV_SAMPLE_TOKENS = seedGateVisits().map((v) => ({ token: v.token, label: `${v.name} (${STATUS_LABEL[v.status]})` }))
