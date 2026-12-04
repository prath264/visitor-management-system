/**
 * Last-4 rule by ID type. ASSUMPTION: Aadhaar = 4 digits; PAN = 3 digits then 1 letter (a PAN ends in a letter).
 * Other ID types keep 4 digits.
 */
export const isPan = (idType) => idType === 'PAN'
export const last4Valid = (idType, v) => (isPan(idType) ? /^\d{3}[A-Za-z]$/.test(v) : /^\d{4}$/.test(v))
export const last4Message = (idType) => (isPan(idType) ? '3 digits then 1 letter, for example 123A.' : 'Exactly 4 digits.')
export const cleanLast4 = (idType, v) => {
  if (!isPan(idType)) return v.replace(/\D/g, '').slice(0, 4)
  const digits = v.slice(0, 3).replace(/\D/g, '')
  return v.length > 3 || digits.length === 3 ? digits + v.slice(3).replace(/[^A-Za-z]/g, '').slice(0, 1).toUpperCase() : digits
}
