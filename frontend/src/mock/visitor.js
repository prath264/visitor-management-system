/*
  MOCK data for the visitor portal (UC-01 Normal Visitor). Replaced by the
  FastAPI backend later; see src/mock/visitorApi.js for the calls.

  Field shape follows tables 25.1 and 25.2 of the master flow document.
  Anything tagged ASSUMPTION is a recommendation from the Visitor Page Plan
  that Acme has not confirmed yet (questions Q1 to Q9).
*/

/** ASSUMPTION (Q1): only Normal Visitor is offered at launch. */
export const VISIT_TYPES = [{ id: 'NORMAL', label: 'Normal Visitor' }]

/** ASSUMPTION (Q6): placeholder purposes until Acme sends the real list. */
export const VISIT_PURPOSES = [
  'Official meeting',
  'Interview',
  'Vendor / supplier meeting',
  'Document submission',
  'Site inspection',
  'Other',
]

/** Placeholder sites. The real list comes from admin location policy (UC-10). */
export const LOCATIONS = [
  { id: 'HO-MAIN', name: 'Acme Head Office' },
  { id: 'DEPOT-NORTH', name: 'North Depot' },
  { id: 'STN-SOUTH', name: 'South Station' },
]

/*
  Location policy decides which fields show and which are mandatory
  (master doc sections 3, 14 and 24.14). The frontend draws the form from
  this object rather than hard-coding it.
*/
const BASE_POLICY = {
  visitTypes: ['NORMAL'],
  fields: {
    building: { show: true, required: false, options: [] },
    gate: { show: false, required: false, options: [] },
    photo: { show: true, required: true },        // Agreed: live photo is enough
    idProof: { show: false, required: false },    // Agreed: hidden unless the location needs it
    email: { show: true, required: true },        // ASSUMPTION (Q2): mandatory, pass goes by email
    company: { show: true, required: true },      // ASSUMPTION (Q3): mandatory, "Individual" allowed
    visitorRefId: { show: false, required: false }, // ASSUMPTION (Q4): hidden until Acme defines it
  },
  booking: {
    maxDaysAhead: 30,       // ASSUMPTION (Q8): per-location value, placeholder
    sameDayAllowed: true,
    minLeadMinutes: 60,
  },
  hours: { start: '09:00', end: '18:00' },
  maxDurationHours: 8,
  declarationText: null,    // ASSUMPTION (Q7): no declaration until Acme provides wording
}

export const POLICIES = {
  'HO-MAIN': {
    ...BASE_POLICY,
    fields: {
      ...BASE_POLICY.fields,
      building: { show: true, required: true, options: ['Tower A', 'Tower B', 'Annexe'] },
      gate: { show: true, required: true, options: ['Gate 1 (Main)', 'Gate 2 (Service road)'] },
    },
  },
  'DEPOT-NORTH': {
    ...BASE_POLICY,
    fields: {
      ...BASE_POLICY.fields,
      building: { show: true, required: false, options: ['Admin Block', 'Workshop', 'Stabling Yard Office'] },
      gate: { show: true, required: true, options: ['Depot Main Gate'] },
      // Mock: shows how a location can switch on ID proof.
      idProof: { show: true, required: true, types: ['Aadhaar', 'PAN', 'Driving Licence', 'Passport', 'Voter ID'] },
    },
    hours: { start: '08:00', end: '17:00' },
    maxDurationHours: 6,
  },
  'STN-SOUTH': {
    ...BASE_POLICY,
    booking: { ...BASE_POLICY.booking, sameDayAllowed: false },
  },
}

/*
  Mock staff directory. In production this is a backend search over the
  M365 directory. ASSUMPTION (Q5): the public page shows only name and
  department, and only after OTP with 3+ characters typed.
*/
export const HOSTS = [
  { id: 'E1001', name: 'Priya Nair', department: 'Planning' },
  { id: 'E1002', name: 'Rahul Deshmukh', department: 'Civil Engineering' },
  { id: 'E1003', name: 'Anita Kulkarni', department: 'Human Resources' },
  { id: 'E1004', name: 'Sanjay Patil', department: 'Rolling Stock' },
  { id: 'E1005', name: 'Meera Iyer', department: 'Finance' },
  { id: 'E1006', name: 'Vikram Joshi', department: 'Security' },
  { id: 'E1007', name: 'Farhan Shaikh', department: 'Information Technology' },
  { id: 'E1008', name: 'Pooja Rane', department: 'Procurement' },
]

/** Visit statuses from master doc section 15, with what the visitor sees. */
export const VISIT_STATUS = {
  SUBMITTED: { label: 'Submitted', tone: 'info', message: 'Waiting for your host to approve.' },
  PENDING_HOST_APPROVAL: { label: 'Pending host approval', tone: 'info', message: 'Waiting for your host to approve.' },
  // Read-only label for old rows only. New visits never enter this status (D3).
  PENDING_SECURITY_APPROVAL: { label: 'Old: pending security approval', tone: 'info', message: 'This older request was waiting for security. Please contact reception.' },
  APPROVED: { label: 'Approved', tone: 'success', message: 'Your visit is approved. Show this QR code at the gate.' },
  PASS_ISSUED: { label: 'Pass issued', tone: 'success', message: 'Your visit is approved. Show this QR code at the gate.' },
  CHECKED_IN: { label: 'Checked in', tone: 'success', message: 'You are checked in.' },
  INSIDE: { label: 'Inside premises', tone: 'success', message: 'You are checked in.' },
  CHECKED_OUT: { label: 'Checked out', tone: 'muted', message: 'Visit completed.' },
  COMPLETED: { label: 'Completed', tone: 'muted', message: 'Visit completed.' },
  REJECTED: { label: 'Rejected', tone: 'danger', message: 'Your request was not approved.' },
  CANCELLED: { label: 'Cancelled', tone: 'muted', message: 'This visit was cancelled.' },
  EXPIRED: { label: 'Expired', tone: 'muted', message: 'This pass has expired.' },
  NO_SHOW: { label: 'No show', tone: 'muted', message: 'This visit was marked as a no-show.' },
}

/** The policy for a location; unknown locations get the default rules. */
export const policyFor = (locationId) => POLICIES[locationId] ?? BASE_POLICY

export const PASS_VISIBLE = ['APPROVED', 'PASS_ISSUED']
export const CAN_CANCEL = ['SUBMITTED', 'PENDING_HOST_APPROVAL', 'APPROVED', 'PASS_ISSUED']
export const CAN_RESCHEDULE = ['APPROVED', 'PASS_ISSUED']
export const START_NEW = ['REJECTED', 'CANCELLED', 'EXPIRED', 'NO_SHOW', 'CHECKED_OUT', 'COMPLETED']

/** Mock-only OTP so the flow can be tried without SMS. */
export const MOCK_OTP = '123456'

/** OTP rules. ASSUMPTION: limits are placeholders until Acme sets them (doc section 5 only says "limited"). */
export const OTP_RULES = {
  length: 6,
  expirySeconds: 300,
  resendAfterSeconds: 30,
  maxResends: 3,
  maxWrongAttempts: 5,
}
