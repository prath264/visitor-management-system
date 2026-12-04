/*
  Admin portal API (staff session cookie) and the Department Approver queue.

  Built on the backend today:  POST /api/admin/directory/sync
  Planned, NOT built yet (the call below is tried first; while the backend answers 404 the page shows demo
  data with a visible "demo data" notice, so it switches to real data with no frontend change):

    A2  GET   /api/admin/users                    PATCH /api/admin/users/{id}   { roles, approverDepartments, locationIds, securitySupervisor, active }
    A3  GET   /api/admin/locations                POST /api/admin/locations     PATCH /api/admin/locations/{id}   { name, type, restricted, active, gates }
    A4  GET   /api/admin/locations/{id}/policies  POST /api/admin/locations/{id}/policies { ...rules, changeReason } (publishes a new version)
    A8  GET   /api/admin/audit?actor=&action=&entity=&from=&to=&page=
    H8  GET   /api/host/department/visits          approve / reject reuse /api/host/visits/{id}/approve|reject
*/
import { ApiError, USE_MOCK, http } from './http'
import { seedAudit, seedPolicies, seedSites, seedUsers } from '@/mock/admin'

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms))
const store = { users: seedUsers(), sites: seedSites(), policies: seedPolicies(), audit: seedAudit() }

/** Tries the real endpoint; while it does not exist (404/405) answers from demo data. Returns { data, demo }. */
export async function withFallback(real, demo) {
  if (!USE_MOCK) {
    try {
      return { data: await real(), demo: false }
    } catch (e) {
      if (!(e instanceof ApiError) || ![404, 405].includes(e.status)) throw e
    }
  }
  await wait()
  return { data: structuredClone(await demo()), demo: true }
}

/** POST /api/admin/directory/sync -> { seen, added, updated, reactivated, deactivated, skipped, active } */
export async function syncDirectory() {
  if (USE_MOCK) {
    await wait(800)
    return { seen: 412, added: 3, updated: 9, reactivated: 0, deactivated: 1, skipped: 2, active: 409 }
  }
  return http('/api/admin/directory/sync', { method: 'POST' })
}

/* ---- A2 users and roles ---- */
export const listUsers = () => withFallback(() => http('/api/admin/users'), () => store.users)
export const saveUser = (id, patch) => withFallback(
  () => http(`/api/admin/users/${id}`, { method: 'PATCH', body: patch }),
  () => { const u = store.users.find((x) => x.id === id); Object.assign(u, patch); return u },
)

/* ---- A3 sites and gates ---- */
export const listSites = () => withFallback(() => http('/api/admin/locations'), () => store.sites)
export const saveSite = (site) => withFallback(
  () => (site.isNew
    ? http('/api/admin/locations', { method: 'POST', body: site })
    : http(`/api/admin/locations/${site.id}`, { method: 'PATCH', body: site })),
  () => {
    const i = store.sites.findIndex((s) => s.id === site.id)
    const clean = Object.fromEntries(Object.entries(site).filter(([k]) => k !== 'isNew'))
    if (i >= 0) store.sites[i] = clean
    else store.sites.push(clean)
    return clean
  },
)

/* ---- A4 policies ---- */
export const listPolicies = (locationId) => withFallback(
  () => http(`/api/admin/locations/${locationId}/policies`),
  () => store.policies[locationId] ?? [],
)
export const publishPolicy = (locationId, rules) => withFallback(
  () => http(`/api/admin/locations/${locationId}/policies`, { method: 'POST', body: rules }),
  () => {
    const list = store.policies[locationId] ?? (store.policies[locationId] = [])
    const today = new Date().toISOString().slice(0, 10)
    const cur = list.find((p) => ['current', 'published'].includes(p.status))
    if (cur) Object.assign(cur, { status: 'retired', effectiveTo: today })
    const next = { ...rules, version: (list.at(-1)?.version ?? 0) + 1, status: 'published', effectiveFrom: today, effectiveTo: null, publishedBy: 'You (demo)', publishedAt: new Date().toISOString() }
    list.push(next)
    return next
  },
)

/* ---- A8 audit ---- */
export const listAudit = ({ q = '', action = '' } = {}) => withFallback(
  () => http('/api/admin/audit', { query: { q, action } }),
  () => store.audit.filter((e) => (!action || e.action === action) && (!q || `${e.actorName} ${e.entityId}`.toLowerCase().includes(q.toLowerCase()))),
)


/* ---- H8 department approvals ---- */
export const listDepartmentVisits = () => withFallback(
  () => http('/api/host/department/visits?status=PENDING_HOST_APPROVAL'),
  () => [
    { id: 'VR-2026-000140', status: 'PENDING_HOST_APPROVAL', departmentId: 'd-planning', department: 'Planning', host: null, visitor: { name: 'Arjun Patil', company: 'Freelance consultant' }, purpose: 'Interview', date: new Date().toISOString().slice(0, 10), startTime: '15:00', endTime: '16:00' },
    { id: 'VR-2026-000141', status: 'PENDING_HOST_APPROVAL', departmentId: 'd-planning', department: 'Planning', host: null, visitor: { name: 'Fatima Sheikh', company: 'Tata Projects' }, purpose: 'Contract discussion', date: new Date().toISOString().slice(0, 10), startTime: '17:00', endTime: '18:00' },
  ],
)
