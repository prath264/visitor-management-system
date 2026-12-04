/*
  MOCK API for the visitor portal. Each function stands in for one backend
  call from the Visitor Page Plan (names are proposals):

    sendOtp        POST /api/visitor/otp/send
    verifyOtp      POST /api/visitor/otp/verify      -> short-lived visitor JWT
    getLocations   GET  /api/locations
    getPolicy      GET  /api/locations/{id}/policy
    searchHosts    GET  /api/hosts/search?q=
    uploadPhoto    POST /api/visitor/photo           -> MinIO object key
    submitVisit    POST /api/visits                  -> Request ID
    listMyVisits   GET  /api/visitor/visits
    getVisit       GET  /api/visits/{id}
    cancelVisit    POST /api/visits/{id}/cancel
    rescheduleVisit POST /api/visits/{id}/reschedule

  The frontend validates to help the visitor; the backend must re-check
  everything (master doc section 20). Visits are kept in sessionStorage
  here only so a refresh keeps the demo data. Swap this file for real fetch
  calls once FastAPI exists; the function signatures stay the same.
*/
import { validateSchedule } from '@/lib/schedule'
import { HOSTS, LOCATIONS, MOCK_OTP, OTP_RULES, POLICIES, policyFor } from './visitor'

const STORE_KEY = 'vms.mock.visits'
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms))

export class ApiError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

function loadVisits() {
  try {
    const visits = JSON.parse(sessionStorage.getItem(STORE_KEY)) ?? []
    // Visits saved before locationId was stored: look it up from the location name.
    return visits.map((v) => (v.locationId ? v : { ...v, locationId: LOCATIONS.find((l) => l.name === v.location)?.id }))
  } catch { return [] }
}
function saveVisits(visits) {
  try { sessionStorage.setItem(STORE_KEY, JSON.stringify(visits)) } catch { /* private mode */ }
}

const otpState = new Map() // mobile -> { sentAt, resends, wrong }

function requireToken(token) {
  if (!token?.startsWith('mock.')) throw new ApiError('UNAUTHENTICATED', 'Your session has ended. Verify your mobile number again.')
  return token.slice(5) // the mobile number
}

function randomId(n) {
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, n * 2)
}

/** Mock of the signed static pass token. The QR carries only this, never personal details (doc 24.14). */
function mockPassToken(visitId) {
  return `VAMS1.${visitId}.${randomId(8)}.${randomId(12)}`
}

export async function sendOtp(mobile) {
  await wait()
  const s = otpState.get(mobile) ?? { resends: -1, wrong: 0 }
  if (s.resends >= OTP_RULES.maxResends) throw new ApiError('OTP_RESEND_LIMIT', 'You have reached the resend limit. Please try again later.')
  otpState.set(mobile, { ...s, sentAt: Date.now(), resends: s.resends + 1, wrong: 0 })
  return { expiresInSeconds: OTP_RULES.expirySeconds, resendAfterSeconds: OTP_RULES.resendAfterSeconds, resendsLeft: OTP_RULES.maxResends - s.resends - 1 }
}

export async function verifyOtp(mobile, otp) {
  await wait()
  const s = otpState.get(mobile)
  if (!s) throw new ApiError('OTP_NOT_SENT', 'Please request an OTP first.')
  if (Date.now() - s.sentAt > OTP_RULES.expirySeconds * 1000) throw new ApiError('OTP_EXPIRED', 'This OTP has expired. Please request a new one.')
  if (s.wrong >= OTP_RULES.maxWrongAttempts) throw new ApiError('OTP_LOCKED', 'Too many wrong attempts. Please request a new OTP.')
  if (otp !== MOCK_OTP) {
    s.wrong += 1
    const left = OTP_RULES.maxWrongAttempts - s.wrong
    throw new ApiError('OTP_INVALID', left > 0 ? `That OTP is not correct. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Too many wrong attempts. Please request a new OTP.')
  }
  otpState.delete(mobile)
  return { token: `mock.${mobile}`, expiresInSeconds: 30 * 60 }
}

export async function getLocations() {
  await wait(250)
  return LOCATIONS
}

export async function getPolicy(locationId) {
  await wait(250)
  const policy = POLICIES[locationId]
  if (!policy) throw new ApiError('NOT_FOUND', 'This location is not available.')
  return policy
}

// Host search is the first visitor call wired to the real backend (staff synced from Microsoft 365).
// Until the visitor OTP APIs exist, the backend accepts this mock token in dev only.
// Set VITE_MOCK_HOSTS=true to search the demo list in mock/visitor.js instead (no backend needed).
const USE_MOCK_HOSTS = import.meta.env.VITE_MOCK_HOSTS === 'true'
const seenHosts = new Map() // id -> host, so the mock submitVisit can show the chosen host

export async function searchHosts(token, q) {
  requireToken(token)
  const term = q.trim()
  if (term.length < 3) return []
  let hosts
  if (USE_MOCK_HOSTS) {
    await wait(300)
    const words = term.toLowerCase().split(/\s+/)
    hosts = HOSTS.filter((h) => words.every((w) => h.name.toLowerCase().includes(w))).slice(0, 8)
  } else {
    const res = await fetch(`/api/hosts/search?q=${encodeURIComponent(term)}`, {
      headers: { 'X-Visitor-Token': token },
      credentials: 'include',
    })
    if (!res.ok) throw new ApiError('HOST_SEARCH_FAILED', 'Staff search is not available right now.')
    hosts = await res.json()
  }
  hosts.forEach((h) => seenHosts.set(h.id, h))
  return hosts
}

export async function uploadPhoto(token, dataUrl) {
  requireToken(token)
  await wait(500)
  if (!dataUrl?.startsWith('data:image/')) throw new ApiError('BAD_PHOTO', 'The photo could not be read. Please retake it.')
  return { photoKey: `visitor-photos/${randomId(10)}.jpg` }
}

export async function submitVisit(token, draft) {
  const mobile = requireToken(token)
  await wait(700)
  const visits = loadVisits()
  const today = new Date().toISOString().slice(0, 10).replaceAll('-', '')
  const id = `VR-${today}-${String(1000 + visits.length + 1).slice(1)}`
  const location = LOCATIONS.find((l) => l.id === draft.locationId)
  const host = seenHosts.get(draft.hostId) ?? HOSTS.find((h) => h.id === draft.hostId)
  const visit = {
    id,
    mobile,
    status: 'PENDING_HOST_APPROVAL',
    createdAt: new Date().toISOString(),
    channel: 'VISITOR_WEB',
    visitType: draft.visitType,
    locationId: draft.locationId,
    location: location?.name,
    building: draft.building,
    gate: draft.gate,
    visitorName: draft.fullName,
    email: draft.email,
    company: draft.company,
    host: host ? { name: host.name, department: host.department } : null,
    purpose: draft.purpose === 'Other' ? `Other: ${draft.purposeOther}` : draft.purpose,
    date: draft.date,
    startTime: draft.startTime,
    endTime: draft.endTime,
    remarks: draft.remarks,
    photoKey: draft.photoKey,
    passToken: null,
    statusChangedAt: new Date().toISOString(),
    rejectionReason: null,
  }
  saveVisits([visit, ...visits])
  return { id, status: visit.status }
}

export async function listMyVisits(token) {
  const mobile = requireToken(token)
  await wait(300)
  return loadVisits().filter((v) => v.mobile === mobile)
}

export async function getVisit(token, id) {
  const mobile = requireToken(token)
  await wait(300)
  const v = loadVisits().find((x) => x.id === id && x.mobile === mobile)
  if (!v) throw new ApiError('NOT_FOUND', 'We could not find this visit.')
  return v
}

function updateVisit(mobile, id, patch) {
  const visits = loadVisits()
  const i = visits.findIndex((x) => x.id === id && x.mobile === mobile)
  if (i < 0) throw new ApiError('NOT_FOUND', 'We could not find this visit.')
  visits[i] = { ...visits[i], ...patch, statusChangedAt: new Date().toISOString() }
  saveVisits(visits)
  return visits[i]
}

export async function cancelVisit(token, id, reason) {
  const mobile = requireToken(token)
  await wait()
  if (!reason?.trim()) throw new ApiError('REASON_REQUIRED', 'Please give a reason for cancelling.')
  return updateVisit(mobile, id, { status: 'CANCELLED', cancelReason: reason.trim(), passToken: null })
}

/**
 * Reschedule re-runs approval and makes the old pass invalid (doc 11, 25.9).
 * The reason is required (doc 25.2) and the new time must meet the location policy (doc 11, 24.9).
 */
export async function rescheduleVisit(token, id, { date, startTime, endTime, reason }) {
  const mobile = requireToken(token)
  await wait()
  if (!reason?.trim()) throw new ApiError('REASON_REQUIRED', 'Please give a reason for rescheduling.')
  const visit = loadVisits().find((x) => x.id === id && x.mobile === mobile)
  if (!visit) throw new ApiError('NOT_FOUND', 'We could not find this visit.')
  const problem = Object.values(validateSchedule({ date, startTime, endTime }, policyFor(visit.locationId)))[0]
  if (problem) throw new ApiError('POLICY_VIOLATION', problem)
  return updateVisit(mobile, id, { date, startTime, endTime, rescheduleReason: reason.trim(), status: 'PENDING_HOST_APPROVAL', passToken: null })
}

/** DEV ONLY: lets a reviewer preview each status card. There is no such call in production. */
export async function mockSetStatus(token, id, status) {
  const mobile = requireToken(token)
  await wait(150)
  const patch = { status }
  if (status === 'APPROVED' || status === 'PASS_ISSUED') patch.passToken = mockPassToken(id)
  else patch.passToken = null
  if (status === 'REJECTED') patch.rejectionReason = 'Your host is not available on the selected date. Please request another date.'
  return updateVisit(mobile, id, patch)
}
