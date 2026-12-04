/*
  MOCK data for the host portal. Replace with the FastAPI endpoints
  (GET /api/host/requests, POST /api/host/requests/{id}/approve, ...).

  Times are generated relative to "now" so the dashboard always looks like a
  normal working day, whenever it is opened.
*/

const pad = (n) => String(n).padStart(2, '0')
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

/** Rounds to the quarter hour so mock times look like real bookings. */
function roundQuarter(d) {
  const r = new Date(d)
  r.setMinutes(Math.round(r.getMinutes() / 15) * 15, 0, 0)
  return r
}

/** A visit window starting `startMin` minutes from now, lasting `durMin` minutes. */
function windowAt(startMin, durMin = 60) {
  const start = roundQuarter(new Date(Date.now() + startMin * 60_000))
  const end = new Date(start.getTime() + durMin * 60_000)
  return { date: isoDate(start), from: hhmm(start), to: hhmm(end) }
}

/** A visit window `days` days from today at a fixed clock time. */
function windowOnDay(days, from, to) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return { date: isoDate(d), from, to }
}

const ago = (min) => new Date(Date.now() - min * 60_000).toISOString()

const LOCATIONS = {
  hq: 'Acme HQ, Central – Level 4 Conference Room',
  depot: 'North Depot – Admin Block',
  central: 'Central Station – Station Control Room',
  south: 'South Station – Concourse Office',
}

/**
 * Temporary link from these mock locations to the visitor portal's location policies
 * (mock/visitor.js), so a host reschedule gets the same checks. Goes away when both
 * portals share one visit format with a locationId (Lord I1). Central Station has no
 * policy in the visitor mock, so the default rules apply there.
 */
export const LOCATION_POLICY_ID = {
  [LOCATIONS.hq]: 'HO-MAIN',
  [LOCATIONS.depot]: 'DEPOT-NORTH',
  [LOCATIONS.south]: 'STN-SOUTH',
}

const HOST = 'Priya Nair'

function history(...rows) {
  return rows.map(([minAgo, actor, role, from, to, note]) => ({ at: ago(minAgo), actor, role, from, to, note }))
}

const submitted = (min, from = null, to = 'PENDING_HOST_APPROVAL') =>
  [min, 'Visitor (OTP verified)', 'Visitor', from, to, 'Request submitted']

export function seedHostRequests() {
  return [
    // ---- Waiting for this host's decision -------------------------------
    {
      id: 'VR-2026-004811', status: 'PENDING_HOST_APPROVAL', hostDecision: null,
      visitor: { name: 'Rohan Mehta', company: 'Larsen & Toubro', mobile: '+91 98XXXXXX21' },
      purpose: 'Design review – Line 3 signalling', location: LOCATIONS.hq,
      ...windowAt(180, 90), remarks: 'Bringing a laptop.', submittedAt: ago(190),
      history: history(submitted(190)),
    },
    {
      id: 'VR-2026-004817', status: 'PENDING_HOST_APPROVAL', hostDecision: null,
      visitor: { name: 'Kavita Iyer', company: 'Siemens Mobility', mobile: '+91 97XXXXXX08' },
      purpose: 'Control room walkthrough', location: LOCATIONS.central,
      ...windowOnDay(1, '11:00', '12:30'), remarks: '', submittedAt: ago(55),
      history: history(submitted(55)),
    },
    {
      id: 'VR-2026-004820', status: 'PENDING_HOST_APPROVAL', hostDecision: null,
      visitor: { name: 'Arjun Patil', company: 'Freelance consultant', mobile: '+91 99XXXXXX45' },
      purpose: 'Interview – Planning department', location: LOCATIONS.hq,
      ...windowOnDay(1, '15:00', '16:00'), remarks: 'Second-round interview.', submittedAt: ago(20),
      history: history(submitted(20)),
    },
    {
      id: 'VR-2026-004822', status: 'PENDING_HOST_APPROVAL', hostDecision: null,
      visitor: { name: 'Fatima Sheikh', company: 'Tata Projects', mobile: '+91 90XXXXXX77' },
      purpose: 'Contract discussion', location: LOCATIONS.depot,
      ...windowOnDay(2, '10:00', '11:00'), remarks: '', submittedAt: ago(8),
      history: history(submitted(8)),
    },

    // ---- Approved by host (no security step: D3) -------------------------
    {
      id: 'VR-2026-004790', status: 'APPROVED', hostDecision: 'approved', passId: 'PASS-88240',
      visitor: { name: 'Vikram Rao', company: 'Alstom India', mobile: '+91 98XXXXXX63' },
      purpose: 'Rolling stock inspection', location: LOCATIONS.depot,
      ...windowOnDay(1, '09:30', '12:00'), remarks: 'Safety shoes required.', submittedAt: ago(26 * 60),
      history: history(
        submitted(26 * 60),
        [24 * 60, HOST, 'Host', 'PENDING_HOST_APPROVAL', 'APPROVED', 'Approved; pass sent by email'],
      ),
    },

    // ---- Approved, upcoming ---------------------------------------------
    {
      id: 'VR-2026-004801', status: 'APPROVED', hostDecision: 'approved', passId: 'PASS-88214',
      visitor: { name: 'Sneha Joshi', company: 'Deloitte', mobile: '+91 98XXXXXX12' },
      purpose: 'Audit meeting', location: LOCATIONS.hq,
      ...windowAt(120, 60), remarks: '', submittedAt: ago(20 * 60),
      history: history(
        submitted(20 * 60),
        [19 * 60, HOST, 'Host', 'PENDING_HOST_APPROVAL', 'APPROVED', 'Approved; pass sent by email'],
      ),
    },
    {
      id: 'VR-2026-004803', status: 'APPROVED', hostDecision: 'approved', passId: 'PASS-88230',
      visitor: { name: 'Manoj Kulkarni', company: 'Hitachi Rail', mobile: '+91 93XXXXXX90' },
      purpose: 'Vendor presentation', location: LOCATIONS.hq,
      ...windowAt(240, 60), remarks: '', submittedAt: ago(30 * 60),
      history: history(
        submitted(30 * 60),
        [29 * 60, HOST, 'Host', 'PENDING_HOST_APPROVAL', 'APPROVED', 'Approved; pass sent by email'],
      ),
    },
    {
      id: 'VR-2026-004770', status: 'APPROVED', hostDecision: 'approved', passId: 'PASS-88102',
      visitor: { name: 'Ananya Desai', company: 'KPMG', mobile: '+91 91XXXXXX34' },
      purpose: 'Quarterly review', location: LOCATIONS.south,
      ...windowOnDay(3, '14:00', '15:30'), remarks: '', submittedAt: ago(3 * 24 * 60),
      history: history(
        submitted(3 * 24 * 60),
        [3 * 24 * 60 - 45, HOST, 'Host', 'PENDING_HOST_APPROVAL', 'APPROVED', 'Approved; pass sent by email'],
      ),
    },

    // ---- On site now ------------------------------------------------------
    {
      id: 'VR-2026-004795', status: 'CHECKED_IN', hostDecision: 'approved', passId: 'PASS-88190',
      visitor: { name: 'Amit Deshpande', company: 'Systra', mobile: '+91 98XXXXXX56' },
      purpose: 'Meeting – Project team', location: LOCATIONS.hq,
      ...windowAt(-45, 120), checkedInAt: ago(40), remarks: '', submittedAt: ago(2 * 24 * 60),
      history: history(
        submitted(2 * 24 * 60),
        [2 * 24 * 60 - 30, HOST, 'Host', 'PENDING_HOST_APPROVAL', 'APPROVED', 'Approved; pass sent by email'],
        [40, 'Reception Desk', 'Reception', 'APPROVED', 'CHECKED_IN', 'Checked in at Gate 1'],
      ),
    },
    {
      // Window already ended but not checked out: shows as overdue.
      id: 'VR-2026-004788', status: 'CHECKED_IN', hostDecision: 'approved', passId: 'PASS-88177',
      visitor: { name: 'Neha Kulkarni', company: 'AECOM', mobile: '+91 98XXXXXX02' },
      purpose: 'Vendor discussion', location: LOCATIONS.hq,
      ...windowAt(-180, 90), checkedInAt: ago(175), remarks: '', submittedAt: ago(2 * 24 * 60),
      history: history(
        submitted(2 * 24 * 60),
        [2 * 24 * 60 - 60, HOST, 'Host', 'PENDING_HOST_APPROVAL', 'APPROVED', 'Approved; pass sent by email'],
        [175, 'Reception Desk', 'Reception', 'APPROVED', 'CHECKED_IN', 'Checked in at Gate 1'],
      ),
    },

    // ---- Finished / closed -------------------------------------------------
    {
      id: 'VR-2026-004780', status: 'NO_SHOW', hostDecision: 'approved', passId: 'PASS-88160',
      visitor: { name: 'Rahul Verma', company: 'Infosys', mobile: '+91 98XXXXXX88' },
      purpose: 'Software demo', location: LOCATIONS.hq,
      ...windowAt(-150, 60), remarks: '', submittedAt: ago(26 * 60),
      history: history(
        submitted(26 * 60),
        [25 * 60, HOST, 'Host', 'PENDING_HOST_APPROVAL', 'APPROVED', 'Approved; pass sent by email'],
        [80, 'System', 'System', 'APPROVED', 'NO_SHOW', 'Visit window ended without check-in'],
      ),
    },
    {
      id: 'VR-2026-004760', status: 'CHECKED_OUT', hostDecision: 'approved', passId: 'PASS-88120',
      visitor: { name: 'Rajiv Sharma', company: 'Afcons', mobile: '+91 98XXXXXX19' },
      purpose: 'Site visit', location: LOCATIONS.south,
      ...windowOnDay(-1, '10:00', '12:00'), checkedInAt: null, remarks: '', submittedAt: ago(3 * 24 * 60),
      history: history(
        submitted(3 * 24 * 60),
        [3 * 24 * 60 - 20, HOST, 'Host', 'PENDING_HOST_APPROVAL', 'APPROVED', 'Approved; pass sent by email'],
        [26 * 60, 'Reception Desk', 'Reception', 'APPROVED', 'CHECKED_IN', 'Checked in at Gate 2'],
        [24 * 60, 'Reception Desk', 'Reception', 'CHECKED_IN', 'CHECKED_OUT', 'Checked out at Gate 2'],
      ),
    },
    {
      id: 'VR-2026-004712', status: 'CHECKED_OUT', hostDecision: 'approved', passId: 'PASS-87990',
      visitor: { name: 'Sana Shaikh', company: 'Candidate', mobile: '+91 98XXXXXX40' },
      purpose: 'Interview – HR', location: LOCATIONS.hq,
      ...windowOnDay(-6, '11:00', '12:00'), remarks: '', submittedAt: ago(8 * 24 * 60),
      history: history(
        submitted(8 * 24 * 60),
        [8 * 24 * 60 - 90, HOST, 'Host', 'PENDING_HOST_APPROVAL', 'APPROVED', 'Approved; pass sent by email'],
        [6 * 24 * 60, 'Reception Desk', 'Reception', 'APPROVED', 'CHECKED_IN', 'Checked in at Gate 1'],
        [6 * 24 * 60 - 55, 'Reception Desk', 'Reception', 'CHECKED_IN', 'CHECKED_OUT', 'Checked out at Gate 1'],
      ),
    },
    {
      id: 'VR-2026-004750', status: 'REJECTED', hostDecision: 'rejected',
      visitor: { name: 'Deepak Singh', company: 'Unknown Traders', mobile: '+91 98XXXXXX71' },
      purpose: 'Sales meeting', location: LOCATIONS.hq,
      ...windowOnDay(-2, '16:00', '17:00'), remarks: '', submittedAt: ago(4 * 24 * 60),
      rejection: { code: 'REJ-04', remarks: 'No meeting scheduled with this vendor.' },
      history: history(
        submitted(4 * 24 * 60),
        [4 * 24 * 60 - 120, HOST, 'Host', 'PENDING_HOST_APPROVAL', 'REJECTED', 'REJ-04 Host Rejected'],
      ),
    },
    {
      id: 'VR-2026-004741', status: 'REJECTED', hostDecision: 'rejected',
      visitor: { name: 'Pooja Nambiar', company: 'Student', mobile: '+91 98XXXXXX15' },
      purpose: 'College project – station visit', location: LOCATIONS.central,
      ...windowOnDay(-4, '13:00', '14:00'), remarks: '', submittedAt: ago(6 * 24 * 60),
      rejection: { code: 'REJ-06', remarks: 'Control room is not open to visitors. Please apply for the public tour.' },
      history: history(
        submitted(6 * 24 * 60),
        [6 * 24 * 60 - 200, HOST, 'Host', 'PENDING_HOST_APPROVAL', 'REJECTED', 'REJ-06 Location Restriction'],
      ),
    },
    {
      id: 'VR-2026-004733', status: 'CANCELLED', hostDecision: 'approved', passId: 'PASS-87950',
      visitor: { name: 'Harish Gupta', company: 'Bombardier', mobile: '+91 98XXXXXX27' },
      purpose: 'Training session', location: LOCATIONS.depot,
      ...windowOnDay(-3, '10:00', '13:00'), remarks: '', submittedAt: ago(7 * 24 * 60),
      cancelReason: 'Training moved online.',
      history: history(
        submitted(7 * 24 * 60),
        [7 * 24 * 60 - 60, HOST, 'Host', 'PENDING_HOST_APPROVAL', 'APPROVED', 'Approved; pass sent by email'],
        [5 * 24 * 60, HOST, 'Host', 'APPROVED', 'CANCELLED', 'Cancelled: Training moved online. Pass revoked'],
      ),
    },
    {
      id: 'VR-2026-004725', status: 'EXPIRED', hostDecision: null,
      visitor: { name: 'Imran Khan', company: 'Courier – BlueDart', mobile: '+91 98XXXXXX93' },
      purpose: 'Document delivery', location: LOCATIONS.hq,
      ...windowOnDay(-5, '12:00', '12:30'), remarks: '', submittedAt: ago(6 * 24 * 60),
      history: history(
        submitted(6 * 24 * 60),
        [5 * 24 * 60, 'System', 'System', 'PENDING_HOST_APPROVAL', 'EXPIRED', 'Visit date passed without a decision'],
      ),
    },
  ]
}

/** Shown to the host on Reject. [Doc] 16; this subset for hosts is the plan's [Rec]. */
export const REJECTION_CODES = [
  { code: 'REJ-04', label: 'Host Rejected' },
  { code: 'REJ-01', label: 'Invalid Visitor Information' },
  { code: 'REJ-06', label: 'Location Restriction' },
  { code: 'REJ-07', label: 'Outside Permitted Hours' },
  { code: 'REJ-14', label: 'Security Concern' },
  { code: 'REJ-15', label: 'Other' },
]

export const REMARKS_REQUIRED_CODE = 'REJ-15'

export const HOST_NAME = HOST
