/*
  DEMO data for the admin pages (A2, A3, A4, A8, A9) and the department page (H8).
  The backend has no endpoints for these yet; src/api/adminApi.js lists the planned ones and
  switches to the real call as soon as it answers.
*/
export const ALL_ROLES = [
  ['host', 'Host'],
  ['security', 'Security'],
  ['department_approver', 'Department Approver'],
  ['emergency', 'Emergency'],
  ['admin', 'Admin'],
]

export const DEPARTMENTS = ['Planning', 'Operations', 'Finance', 'IT', 'Civil', 'Rolling Stock', 'Stores']

export const seedUsers = () => [
  { id: 'u1', name: 'Priya Nair', email: 'priya.nair@acme.example', department: 'Planning', roles: ['host', 'department_approver'], approverDepartments: ['Planning'], locationIds: [], securitySupervisor: false, active: true },
  { id: 'u2', name: 'Anil Rao', email: 'anil.rao@acme.example', department: 'Operations', roles: ['host'], approverDepartments: [], locationIds: [], securitySupervisor: false, active: true },
  { id: 'u3', name: 'Suresh Kulkarni', email: 'suresh.k@acme.example', department: 'Security', roles: ['security'], approverDepartments: [], locationIds: ['HO-MAIN'], securitySupervisor: true, active: true },
  { id: 'u4', name: 'Meena Joshi', email: 'meena.j@acme.example', department: 'Security', roles: ['security'], approverDepartments: [], locationIds: ['DEPOT-NORTH'], securitySupervisor: false, active: true },
  { id: 'u5', name: 'Vikram Shah', email: 'vikram.shah@acme.example', department: 'IT', roles: ['admin', 'host'], approverDepartments: [], locationIds: [], securitySupervisor: false, active: true },
  { id: 'u6', name: 'Neha Desai', email: 'neha.d@acme.example', department: 'Finance', roles: ['host'], approverDepartments: [], locationIds: [], securitySupervisor: false, active: false },
]

export const seedSites = () => [
  { id: 'HO-MAIN', name: 'Acme Head Office', type: 'office', restricted: false, active: true, gates: ['Gate 1 (Main)', 'Gate 2 (Service road)'] },
  { id: 'DEPOT-NORTH', name: 'North Depot', type: 'depot', restricted: true, active: true, gates: ['Depot Main Gate'] },
  { id: 'STN-SOUTH', name: 'South Station', type: 'station', restricted: false, active: true, gates: [] },
]

const policy = (v, over = {}) => ({
  version: v, status: 'published', effectiveFrom: '2026-11-01', effectiveTo: null, changeReason: 'Initial policy',
  visitTypes: ['NORMAL'], hoursStart: '09:00', hoursEnd: '18:00', maxDurationHours: 8, maxDaysAhead: 30, minLeadMinutes: 60,
  walkInAllowed: true, hostApprovalRequired: true, photoRequired: true, idProofRequired: false, ...over,
})
export const seedPolicies = () => ({
  'HO-MAIN': [policy(1, { effectiveTo: '2026-11-20', status: 'retired' }), policy(2, { effectiveFrom: '2026-11-20', changeReason: 'Longer visiting hours' , hoursEnd: '19:00' })],
  'DEPOT-NORTH': [policy(1, { hoursStart: '08:00', hoursEnd: '17:00', maxDurationHours: 6, idProofRequired: true })],
  'STN-SOUTH': [policy(1)],
})

export const seedAudit = () => {
  const t = (m) => new Date(Date.now() - m * 60_000).toISOString()
  return [
    ['Suresh Kulkarni', 'security', 'VISIT_CHECKED_IN', 'visit', 'VR-2026-000101', 'APPROVED', 'CHECKED_IN', 'GATE', 5],
    ['Priya Nair', 'host', 'VISIT_APPROVED', 'visit', 'VR-2026-000101', 'PENDING_HOST_APPROVAL', 'APPROVED', 'HOST_PORTAL', 40],
    ['Visitor +91 98XXXXXX21', 'visitor', 'VISIT_SUBMITTED', 'visit', 'VR-2026-000101', null, 'PENDING_HOST_APPROVAL', 'VISITOR_WEB', 70],
    ['Vikram Shah', 'admin', 'DIRECTORY_SYNCED', 'directory', 'm365', null, null, 'ADMIN', 130],
    ['Vikram Shah', 'admin', 'POLICY_PUBLISHED', 'location', 'HO-MAIN', null, null, 'ADMIN', 300],
    ['Anil Rao', 'host', 'VISIT_REJECTED', 'visit', 'VR-2026-000099', 'PENDING_HOST_APPROVAL', 'REJECTED', 'HOST_EMAIL', 600],
  ].map(([actorName, actorRole, action, entityType, entityId, oldStatus, newStatus, source, ago], i) => ({
    id: i + 1, at: t(ago), actorName, actorRole, action, entityType, entityId, oldStatus, newStatus, source,
  }))
}

