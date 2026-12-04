/*
  Frontend checks that help the visitor fill the form. The backend re-checks
  every rule (master doc section 20); never rely on these alone.
*/
import { validateSchedule } from '@/lib/schedule'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const NAME_RE = /^[A-Za-z][A-Za-z .'-]{1,79}$/

// Re-exported so existing imports keep working.
export { addDays, dateBounds, localDate } from '@/lib/schedule'

export function validateLocation(d, policy) {
  const e = {}
  if (!d.visitType) e.visitType = 'Select the visit type.'
  if (!d.locationId) e.locationId = 'Select the Acme location you are visiting.'
  if (policy) {
    if (policy.fields.building.show && policy.fields.building.required && !d.building) e.building = 'Select the building or office.'
    if (policy.fields.gate.show && policy.fields.gate.required && !d.gate) e.gate = 'Select the gate you will enter from.'
  }
  return e
}

export function validateDetails(d, policy, photo) {
  const e = {}
  const f = policy.fields
  if (!NAME_RE.test(d.fullName.trim())) e.fullName = 'Enter your full name as on your ID (letters only).'
  if (f.email.show && (f.email.required || d.email) && !EMAIL_RE.test(d.email.trim())) e.email = 'Enter a valid email address. Your pass is sent here.'
  if (f.company.show && f.company.required && !d.company.trim()) e.company = 'Enter your company, or "Individual" if you are not visiting for a company.'
  if (f.idProof.show && f.idProof.required) {
    if (!d.idProofType) e.idProofType = 'Select the ID proof you will carry.'
    if (!d.idProofNumber.trim()) e.idProofNumber = 'Enter the ID number.'
  }
  if (f.photo.show && f.photo.required && !photo) e.photo = 'Take a live photo to continue.'
  return e
}

export function validateVisit(d, policy) {
  const e = {}
  if (!d.hostId) e.hostId = 'Search for and select the Acme staff member you are meeting.'
  if (!d.purpose) e.purpose = 'Select the purpose of your visit.'
  if (d.purpose === 'Other' && !d.purposeOther.trim()) e.purposeOther = 'Describe the purpose of your visit.'
  return { ...e, ...validateSchedule(d, policy) }
}

export function formatDate(s) {
  if (!s) return ''
  return new Date(`${s}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}
