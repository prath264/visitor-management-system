/*
  Visitor portal API. Same function names as src/mock/visitorApi.js, so pages
  import from here and do not care whether the data is real or demo.
  Real calls: backend/app/modules/visitor/router.py, locations/router.py.
*/
import * as mock from '@/mock/visitorApi'
import { ApiError, USE_MOCK, http } from './http'

export { ApiError }

/** Backend VisitOut -> the flat shape the visitor pages already use. */
export function adaptVisit(v) {
  return {
    id: v.id,
    status: v.status,
    channel: v.channel,
    visitType: v.visitType,
    locationId: v.locationId,
    location: v.location,
    building: v.building,
    gate: v.gate,
    visitorName: v.visitor.name,
    mobile: v.visitor.mobile,
    email: v.visitor.email,
    company: v.visitor.company,
    host: { name: v.host.name, department: v.host.department },
    purpose: v.purpose,
    date: v.date,
    startTime: v.startTime,
    endTime: v.endTime,
    remarks: v.remarks,
    hasPhoto: v.hasPhoto,
    passId: v.passId,
    passToken: v.passToken,
    rejectionReason: v.rejection ? (v.rejection.remarks || v.rejection.code) : null,
    holdReason: v.holdReason,
    createdAt: v.createdAt,
    statusChangedAt: v.statusChangedAt,
  }
}

function dataUrlToBlob(dataUrl) {
  const [head, b64] = dataUrl.split(',')
  const type = /data:([^;]+)/.exec(head)?.[1] ?? 'image/jpeg'
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
  return new Blob([bytes], { type })
}

const real = {
  sendOtp: (mobile) => http('/api/visitor/otp/send', { method: 'POST', body: { mobile } }),
  verifyOtp: (mobile, otp) => http('/api/visitor/otp/verify', { method: 'POST', body: { mobile, otp } }),
  getLocations: () => http('/api/locations'),
  getPolicy: (locationId) => http(`/api/locations/${encodeURIComponent(locationId)}/policy`),
  async searchHosts(token, q) {
    const term = q.trim()
    if (term.length < 3) return []
    return http('/api/hosts/search', { token, query: { q: term } })
  },
  async uploadPhoto(token, dataUrl) {
    if (!dataUrl?.startsWith('data:image/')) throw new ApiError('BAD_PHOTO', 'The photo could not be read. Please retake it.')
    const form = new FormData()
    form.append('photo', dataUrlToBlob(dataUrl), 'photo.jpg')
    return http('/api/visitor/photo', { method: 'POST', token, form })
  },
  async submitVisit(token, draft) {
    const v = await http('/api/visits', {
      method: 'POST',
      token,
      body: {
        visitType: draft.visitType,
        locationId: draft.locationId,
        building: draft.building || undefined,
        gate: draft.gate || undefined,
        fullName: draft.fullName,
        email: draft.email || undefined,
        company: draft.company || undefined,
        hostId: draft.hostId,
        purpose: draft.purpose,
        purposeOther: draft.purposeOther || undefined,
        date: draft.date,
        startTime: draft.startTime,
        endTime: draft.endTime,
        remarks: draft.remarks || undefined,
        photoKey: draft.photoKey || undefined,
      },
    })
    return { id: v.id, status: v.status }
  },
  async listMyVisits(token) {
    const r = await http('/api/visitor/visits', { token })
    return r.items.map(adaptVisit)
  },
  async getVisit(token, id) {
    return adaptVisit(await http(`/api/visitor/visits/${encodeURIComponent(id)}`, { token }))
  },
  async cancelVisit(token, id, reason) {
    if (!reason?.trim()) throw new ApiError('REASON_REQUIRED', 'Please give a reason for cancelling.')
    return adaptVisit(await http(`/api/visitor/visits/${encodeURIComponent(id)}/cancel`, { method: 'POST', token, body: { reason: reason.trim() } }))
  },
  async rescheduleVisit(token, id, { date, startTime, endTime, reason }) {
    if (!reason?.trim()) throw new ApiError('REASON_REQUIRED', 'Please give a reason for rescheduling.')
    return adaptVisit(await http(`/api/visitor/visits/${encodeURIComponent(id)}/reschedule`, {
      method: 'POST', token, body: { date, startTime, endTime, reason: reason.trim() },
    }))
  },
  /** DEV ONLY demo helper; there is no such call on the real backend. */
  async mockSetStatus() {
    throw new ApiError('NOT_AVAILABLE', 'Status preview only works with VITE_MOCK_API=true.')
  },
}

const api = USE_MOCK ? mock : real

export const sendOtp = api.sendOtp
export const verifyOtp = api.verifyOtp
export const getLocations = api.getLocations
export const getPolicy = api.getPolicy
export const searchHosts = api.searchHosts
export const uploadPhoto = api.uploadPhoto
export const submitVisit = api.submitVisit
export const listMyVisits = api.listMyVisits
export const getVisit = api.getVisit
export const cancelVisit = api.cancelVisit
export const rescheduleVisit = api.rescheduleVisit
export const mockSetStatus = api.mockSetStatus
