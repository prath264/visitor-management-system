/*
  Guard app (G2-G5) data. Real calls use the reception endpoints that exist today:
    GET  /api/reception/visits?q=&status=   POST /api/reception/check-in   POST /api/reception/check-out
  Not built yet (demo data while the backend answers 404/405): goods list per visit, call notes, hold release.
*/
import { http } from './http'
import { withFallback } from './adminApi'
import { adaptLogRow } from './receptionApi'

const today = () => new Date().toISOString().slice(0, 10)
const demo = {
  visits: [
    { id: 'VR-2026-000301', status: 'APPROVED', visitorName: 'Rohan Mehta', company: 'Larsen & Toubro', mobileLast4: '4521', host: { name: 'Priya Nair', department: 'Planning' }, purpose: 'Official meeting', date: today(), startTime: '11:00', endTime: '13:00', goods: [{ name: 'Laptop', qty: 1 }, { name: 'Sample kit', qty: 2 }], notes: [] },
    { id: 'VR-2026-000302', status: 'APPROVED', visitorName: 'Kavita Iyer', company: 'Siemens Mobility', mobileLast4: '9012', host: { name: 'Anil Rao', department: 'Operations' }, purpose: 'Site inspection', date: today(), startTime: '09:00', endTime: '17:00', goods: [], notes: [] },
    { id: 'VR-2026-000303', status: 'CHECKED_IN', visitorName: 'Sunil More', company: 'L&T Construction', mobileLast4: '7766', host: { name: 'Mahesh Pawar', department: 'Civil' }, purpose: 'Contractor work', date: today(), startTime: '08:00', endTime: '18:00', goods: [{ name: 'Tool bag', qty: 1 }], checkedInAt: new Date(Date.now() - 7200_000).toISOString(), notes: [] },
    { id: 'VR-2026-000304', status: 'ON_HOLD', visitorName: 'Neha Shah', company: 'Acme Audit', mobileLast4: '3310', host: { name: 'Priya Nair', department: 'Planning' }, purpose: 'Audit', date: today(), startTime: '10:00', endTime: '12:00', goods: [], holdKind: 'IDENTITY', holdReason: 'Identity needs manual review', notes: [] },
    { id: 'VR-2026-000306', status: 'ON_HOLD', visitorName: 'Ajay Gupta', company: 'L&T Construction', mobileLast4: '2290', host: { name: 'Mahesh Pawar', department: 'Civil' }, purpose: 'Contractor work', date: today(), startTime: '08:00', endTime: '18:00', goods: [], holdKind: 'MISSING_OUT', holdReason: 'No OUT yesterday (ASSUMPTION Q13). Supervisor must clear before the next IN.', notes: [] },
    { id: 'VR-2026-000305', status: 'ON_HOLD', visitorName: 'Dev Patel', company: 'Vendor Co', mobileLast4: '1288', host: { name: 'Anil Rao', department: 'Operations' }, purpose: 'Delivery inside', date: today(), startTime: '10:00', endTime: '12:00', goods: [{ name: 'Server', qty: 1 }], holdKind: 'GOODS', holdReason: 'Goods not on approved list', notes: [] },
  ],
}
const withGoods = (v) => ({ goods: [], notes: [], ...v })

/** Find a visit by Request ID (scan) or mobile last 4 (manual). */
export const lookupVisit = (q) => withFallback(
  async () => {
    const r = await http(`/api/reception/visits?q=${encodeURIComponent(q.trim())}&pageSize=10`)
    return r.items.map((v) => withGoods(adaptLogRow(v)))
  },
  () => demo.visits.filter((v) => v.id.toLowerCase() === q.trim().toLowerCase() || v.mobileLast4 === q.trim()),
)

export const listInside = () => withFallback(
  async () => (await http('/api/reception/visits?status=CHECKED_IN&pageSize=100')).items.map((v) => withGoods(adaptLogRow(v))),
  () => demo.visits.filter((v) => v.status === 'CHECKED_IN'),
)
export const listHolds = () => withFallback(
  async () => (await http('/api/reception/visits?status=ON_HOLD&pageSize=100')).items.map((v) => withGoods(adaptLogRow(v))),
  () => demo.visits.filter((v) => v.status === 'ON_HOLD'),
)

/** Allow IN / Hold / Deny. identityCheck: PASS | FAIL | MANUAL_REVIEW. */
export const decideEntry = (visit, { decision, identityCheck, code, remarks, quantities }) => withFallback(
  () => http('/api/reception/check-in', { method: 'POST', body: { requestId: visit.id, identityCheck, decision, reasonCode: code || undefined, remarks: remarks || undefined, goodsQuantities: quantities } }),
  () => {
    const v = demo.visits.find((x) => x.id === visit.id)
    if (v) { v.status = decision === 'ALLOW' ? 'CHECKED_IN' : decision === 'HOLD' ? 'ON_HOLD' : 'DENIED'; if (decision === 'HOLD') { v.holdKind = identityCheck === 'PASS' ? 'GOODS' : 'IDENTITY'; v.holdReason = remarks || code } if (decision === 'ALLOW') v.checkedInAt = new Date().toISOString() }
    return v
  },
)
export const recordExit = (visit, { quantities, remarks }) => withFallback(
  () => http('/api/reception/check-out', { method: 'POST', body: { requestId: visit.id, goodsQuantities: quantities, remarks: remarks || undefined } }),
  () => { const v = demo.visits.find((x) => x.id === visit.id); if (v) v.status = 'CHECKED_OUT'; return v },
)
export const addCallNote = (visit, text) => withFallback(
  () => http(`/api/reception/visits/${visit.id}/notes`, { method: 'POST', body: { text } }),
  () => { const v = demo.visits.find((x) => x.id === visit.id); v?.notes.push({ at: new Date().toISOString(), text }); return v },
)
export const releaseHold = (visit) => withFallback(
  () => http(`/api/reception/visits/${visit.id}/release`, { method: 'POST' }),
  () => { const v = demo.visits.find((x) => x.id === visit.id); if (v) v.status = 'APPROVED'; return v },
)
