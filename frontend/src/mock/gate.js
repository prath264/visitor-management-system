/*
  MOCK data for the Security (gate) front page. Replace with the FastAPI
  gate endpoints listed in mock/gateApi.js.

  Reception and Security are one gate role (Prath, 2026-12-02). The gate
  approves and rejects nothing. It checks three things: the visit is approved,
  the goods match the declared list (only when goods are declared), and it is
  the same person. Times are generated relative to "now" so the page always
  looks like a normal working day.
*/

const pad = (n) => String(n).padStart(2, '0')
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

function roundQuarter(d) {
  const r = new Date(d)
  r.setMinutes(Math.round(r.getMinutes() / 15) * 15, 0, 0)
  return r
}

/** A visit window starting `startMin` minutes from now, lasting `durMin` minutes. */
function windowAt(startMin, durMin = 60) {
  const start = roundQuarter(new Date(Date.now() + startMin * 60_000))
  const end = new Date(start.getTime() + durMin * 60_000)
  return { from: hhmm(start), to: hhmm(end), startsAt: start.toISOString(), endsAt: end.toISOString() }
}

const ago = (min) => new Date(Date.now() - min * 60_000).toISOString()

/** The gate this screen is installed at. Real value comes from the guard's gate assignment. */
export const GATE = {
  locationId: 'HO-MAIN',
  location: 'Acme HQ, Central',
  gate: 'Gate 1 – Main Entrance',
}

/** Hold reasons the gate can set. Backend codes follow the master doc statuses. */
export const HOLD_REASONS = {
  IDENTITY_REVIEW: 'Identity check: manual review',
  GOODS_MISMATCH: 'Goods do not match the declared list',
}

const item = (id, name, qty, serial = null) => ({ id, name, qty, serial })

export function seedGateVisits() {
  return [
    {
      id: 'VR-2026-000231', token: 'VAMS1.VR-2026-000231.mock', name: 'Amit Deshpande', company: 'Larsen & Toubro',
      mobileMasked: '98XXXXXX21', host: 'Priya Nair', department: 'Projects', purpose: 'Project review meeting',
      visitType: 'Normal visitor', status: 'APPROVED', ...windowAt(10, 90), goods: [],
    },
    {
      id: 'VR-2026-000232', token: 'VAMS1.VR-2026-000232.mock', name: 'Neha Kulkarni', company: 'Siemens Mobility',
      mobileMasked: '97XXXXXX40', host: 'Rahul Menon', department: 'Signalling', purpose: 'Equipment demo',
      visitType: 'Visitor with goods', status: 'APPROVED', ...windowAt(25, 120),
      goods: [item('g1', 'Laptop – Dell Latitude 7440', 1, 'DL7440-88213'), item('g2', 'Signal tester kit', 1, 'STK-5521'), item('g3', 'Product brochures', 20)],
    },
    {
      id: 'VR-2026-000233', token: 'VAMS1.VR-2026-000233.mock', name: 'Sana Shaikh', company: '—',
      mobileMasked: '99XXXXXX08', host: 'Kavita Rao', department: 'HR', purpose: 'Interview',
      visitType: 'Normal visitor', status: 'APPROVED', ...windowAt(70, 60), goods: [],
    },
    {
      id: 'VR-2026-000234', token: 'VAMS1.VR-2026-000234.mock', name: 'Vikram Joshi', company: 'Blue Dart',
      mobileMasked: '90XXXXXX77', host: 'Priya Nair', department: 'Projects', purpose: 'Document delivery',
      visitType: 'Normal visitor', status: 'PENDING_HOST_APPROVAL', ...windowAt(40, 30), goods: [],
    },
    {
      id: 'VR-2026-000220', token: 'VAMS1.VR-2026-000220.mock', name: 'Rajiv Sharma', company: 'Tata Projects',
      mobileMasked: '98XXXXXX93', host: 'Rahul Menon', department: 'Civil', purpose: 'Site coordination',
      visitType: 'Normal visitor', status: 'CHECKED_IN', ...windowAt(-150, 120), checkedInAt: ago(140), goods: [],
    },
    {
      id: 'VR-2026-000224', token: 'VAMS1.VR-2026-000224.mock', name: 'Farhan Qureshi', company: 'Alstom',
      mobileMasked: '96XXXXXX12', host: 'Kavita Rao', department: 'Rolling Stock', purpose: 'Spares handover',
      visitType: 'Visitor with goods', status: 'CHECKED_IN', ...windowAt(-60, 180), checkedInAt: ago(50),
      goods: [item('g1', 'Brake pad set', 4, 'BP-22-0917'), item('g2', 'Toolbox', 1)],
    },
    {
      id: 'VR-2026-000226', token: 'VAMS1.VR-2026-000226.mock', name: 'Meera Iyer', company: 'KPMG',
      mobileMasked: '93XXXXXX55', host: 'Priya Nair', department: 'Finance', purpose: 'Audit meeting',
      visitType: 'Normal visitor', status: 'CHECKED_IN', ...windowAt(-30, 240), checkedInAt: ago(25), goods: [],
    },
    {
      id: 'VR-2026-000228', token: 'VAMS1.VR-2026-000228.mock', name: 'Arjun Patil', company: 'Freelance',
      mobileMasked: '88XXXXXX30', host: 'Rahul Menon', department: 'Civil', purpose: 'Consultation',
      visitType: 'Normal visitor', status: 'ON_HOLD', holdReason: 'IDENTITY_REVIEW', heldAt: ago(18),
      holdRemarks: 'Face does not clearly match the registration photo.', ...windowAt(-20, 60), goods: [],
    },
    {
      id: 'VR-2026-000210', token: 'VAMS1.VR-2026-000210.mock', name: 'Pooja Shetty', company: 'Infosys',
      mobileMasked: '91XXXXXX64', host: 'Kavita Rao', department: 'IT', purpose: 'Network audit',
      visitType: 'Normal visitor', status: 'CHECKED_OUT', ...windowAt(-240, 120), checkedInAt: ago(235), checkedOutAt: ago(120), goods: [],
    },
    {
      id: 'VR-2026-000212', token: 'VAMS1.VR-2026-000212.mock', name: 'Deepak Nair', company: 'Wipro',
      mobileMasked: '92XXXXXX19', host: 'Priya Nair', department: 'Projects', purpose: 'Vendor discussion',
      visitType: 'Normal visitor', status: 'CHECKED_OUT', ...windowAt(-200, 60), checkedInAt: ago(195), checkedOutAt: ago(140), goods: [],
    },
  ]
}
