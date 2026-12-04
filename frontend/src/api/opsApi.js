/*
  Remaining portal pages: admin home, lists, templates, settings (A1, A5, A6, A10), gate holds (S5),
  reports (S8) and emergency (E1, E2). Same rule as adminApi.js: the real call is tried first; while the
  backend answers 404 the page shows demo data with a visible notice.

  Planned endpoints (not built yet unless noted):
    A1  GET  /api/admin/health                          A5  GET/PUT /api/admin/lists
    A6  GET  /api/admin/templates  PUT /api/admin/templates/{event}   GET /api/admin/notifications/log
    A10 GET/PUT /api/admin/settings
    S5  GET  /api/reception/exceptions   POST /api/reception/exceptions/{id}/note | escalate | release
    S8  GET  /api/reception/summary  (BUILT: stats, 7-day trend)   GET /api/reception/reports?from=&to=
    E1  GET  /api/emergency/muster       POST /api/emergency/muster/{id}  { state }
    E2  GET  /api/emergency/incident     POST /api/emergency/incident  { locationId, reason }   POST /api/emergency/incident/close
*/
import { http } from './http'
import { listSites, withFallback } from './adminApi'

export const getSites = listSites
import { recentActivity, stats, visitorTrend } from '@/mock/reception'

const now = Date.now()
const iso = (minAgo) => new Date(now - minAgo * 60_000).toISOString()

const store = {
  lists: {
    purposes: ['Official meeting', 'Interview', 'Vendor / supplier meeting', 'Document submission', 'Site inspection', 'Other'],
    goodsCategories: ['Tools', 'Electrical', 'Stationery', 'IT equipment', 'Consumables', 'Other'],
    units: ['Nos', 'Kg', 'Litre', 'Box', 'Set'],
    idTypes: ['Aadhaar', 'PAN', 'Driving Licence', 'Passport', 'Voter ID'],
  },
  templates: [
    { event: 'HOST_APPROVAL_REQUEST', title: 'Host: approval needed', subject: 'Visitor waiting for your approval: {{visitorName}}', body: 'Hello {{hostName}}, {{visitorName}} from {{company}} wants to visit on {{date}} at {{time}}.', placeholders: ['hostName', 'visitorName', 'company', 'date', 'time'] },
    { event: 'VISIT_APPROVED', title: 'Visitor: approved', subject: 'Your visit is approved ({{requestId}})', body: 'Hello {{visitorName}}, your visit on {{date}} is approved. Show the QR pass at the gate.', placeholders: ['visitorName', 'requestId', 'date'] },
    { event: 'VISIT_REJECTED', title: 'Visitor: rejected', subject: 'Your visit request was not approved ({{requestId}})', body: 'Hello {{visitorName}}, your request was not approved. Reason: {{reason}}', placeholders: ['visitorName', 'requestId', 'reason'] },
  ],
  settings: { otpMaxResends: 3, otpExpirySeconds: 300, otpMaxWrong: 5, visitorSessionMinutes: 30, staffSessionMinutes: 480, noShowGraceMinutes: 60, reminderMinutes: 30, escalationMinutes: 120 },
  holds: [
    { id: 'h1', kind: 'IDENTITY', visitId: 'VR-2026-000101', visitor: 'Rohan Mehta', reason: 'Manual review: photo does not clearly match', raisedAt: iso(25), notes: [] },
    { id: 'h3', kind: 'MISSING_OUT', visitId: 'VR-2026-000201', visitor: 'Ramesh Yadav (L&T Construction)', reason: 'Contractor worker had no OUT yesterday. Next IN is blocked until a Security Supervisor clears it. ASSUMPTION (Q13).', raisedAt: iso(600), notes: [] },
    { id: 'h2', kind: 'GOODS', visitId: 'VR-2026-000118', visitor: 'Sana Shaikh', reason: 'Goods quantity differs from approved list', raisedAt: iso(90), notes: [], approvalRecorded: false },
  ],
  muster: [
    { id: 'm1', name: 'Rohan Mehta', type: 'Visitor', host: 'Priya Nair', location: 'Acme Head Office', lastEvent: 'IN 11:02 Gate 1', state: 'inside' },
    { id: 'm2', name: 'Kavita Iyer', type: 'Visitor', host: 'Anil Rao', location: 'North Depot', lastEvent: 'IN 10:15 Depot Main Gate', state: 'inside' },
    { id: 'm3', name: 'Sana Shaikh', type: 'Visitor', host: 'Priya Nair', location: 'Acme Head Office', lastEvent: 'IN 09:50 Gate 2', state: 'inside' },
  ],
  incident: null,
}
const clone = (v) => structuredClone(v)

/* A1 */
export const getHealth = () => withFallback(() => http('/api/admin/health'), () => ({
  checks: [
    { name: 'Microsoft 365 sign-in', ok: true, detail: 'Tenant reachable' },
    { name: 'Directory sync', ok: true, detail: 'Last run 3 h ago, 409 active hosts' },
    { name: 'Email (Graph mail)', ok: true, detail: '0 queued, 0 failed today' },
    { name: 'OTP SMS', ok: false, detail: 'Provider not configured yet' },
    { name: 'Database', ok: true, detail: 'Primary and 2 replicas healthy' },
  ],
  totals: [['Visits today', 28], ['Inside now', 8], ['Waiting for host', 5], ['Holds open', 2]],
}))

/* A5 */
export const getLists = () => withFallback(() => http('/api/admin/lists'), () => store.lists)
export const saveLists = (lists) => withFallback(() => http('/api/admin/lists', { method: 'PUT', body: lists }), () => { store.lists = clone(lists); return store.lists })

/* A6 */
export const getTemplates = () => withFallback(() => http('/api/admin/templates'), () => store.templates)
export const saveTemplate = (t) => withFallback(
  () => http(`/api/admin/templates/${t.event}`, { method: 'PUT', body: { subject: t.subject, body: t.body } }),
  () => { Object.assign(store.templates.find((x) => x.event === t.event), { subject: t.subject, body: t.body }); return t },
)

/* A10 */
export const getSettings = () => withFallback(() => http('/api/admin/settings'), () => store.settings)
export const saveSettings = (s) => withFallback(() => http('/api/admin/settings', { method: 'PUT', body: s }), () => { store.settings = clone(s); return store.settings })

/* S5 */
export const listHolds = () => withFallback(() => http('/api/reception/exceptions'), () => store.holds)
export const holdAction = (id, action, body = {}) => withFallback(
  () => http(`/api/reception/exceptions/${id}/${action}`, { method: 'POST', body }),
  () => {
    const h = store.holds.find((x) => x.id === id)
    if (action === 'note') h.notes.push({ at: new Date().toISOString(), text: body.text })
    if (action === 'record-approval') h.approvalRecorded = true
    if (action === 'release') store.holds = store.holds.filter((x) => x.id !== id)
    return h
  },
)

/* S8: the summary endpoint is real; the extra counts are demo until /reports exists. */
export async function getReports() {
  const real = await withFallback(() => http('/api/reception/summary'), () => ({ stats, visitorTrend, recentActivity }))
  return { data: { ...real.data, extra: { denied: 2, holds: 2, noShows: 3 } }, demo: real.demo }
}

/* E1, E2 */
export const getMuster = () => withFallback(() => http('/api/emergency/muster'), () => store.muster)
export const setMusterState = (id, state) => withFallback(
  () => http(`/api/emergency/muster/${id}`, { method: 'POST', body: { state } }),
  () => { store.muster.find((m) => m.id === id).state = state; return state },
)
export const getIncident = () => withFallback(() => http('/api/emergency/incident'), () => store.incident)
export const startIncident = (body) => withFallback(
  () => http('/api/emergency/incident', { method: 'POST', body }),
  () => { store.incident = { ...body, startedAt: new Date().toISOString() }; return store.incident },
)
export const closeIncident = () => withFallback(
  () => http('/api/emergency/incident/close', { method: 'POST' }),
  () => { store.incident = null; store.muster.forEach((m) => { if (m.state === 'safe') m.state = 'inside' }); return null },
)
