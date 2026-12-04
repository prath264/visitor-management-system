/** Shared labels and formatters for the host portal. */

export const STATUS = {
  PENDING_HOST_APPROVAL: { label: 'Needs your decision', variant: 'warning' },
  PENDING_SECURITY_APPROVAL: { label: 'Old: awaiting security', variant: 'info' },
  APPROVED: { label: 'Approved', variant: 'success' },
  REJECTED: { label: 'Rejected', variant: 'danger' },
  CHECKED_IN: { label: 'Inside', variant: 'default' },
  CHECKED_OUT: { label: 'Completed', variant: 'muted' },
  CANCELLED: { label: 'Cancelled', variant: 'muted' },
  EXPIRED: { label: 'Expired', variant: 'muted' },
  NO_SHOW: { label: 'No-show', variant: 'danger' },
}

const pad = (n) => String(n).padStart(2, '0')

export function todayIso(offsetDays = 0) {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** "Today", "Tomorrow", or "Tue, 3 Dec". */
export function formatDay(iso) {
  if (iso === todayIso()) return 'Today'
  if (iso === todayIso(1)) return 'Tomorrow'
  if (iso === todayIso(-1)) return 'Yesterday'
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
}

/** "14:30" -> "2:30 PM" */
export function formatTime(hhmm) {
  const [h, m] = hhmm.split(':').map(Number)
  const suffix = h >= 12 ? 'PM' : 'AM'
  return `${((h + 11) % 12) + 1}:${pad(m)} ${suffix}`
}

export const formatWindow = (r) => `${formatDay(r.date)}, ${formatTime(r.from)} – ${formatTime(r.to)}`

export function formatStamp(iso) {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true,
  })
}

/** "8 min", "3 h 10 min", "2 days" */
export function formatWaiting(min) {
  if (min < 60) return `${min} min`
  if (min < 24 * 60) {
    const h = Math.floor(min / 60)
    const m = min % 60
    return m ? `${h} h ${m} min` : `${h} h`
  }
  const days = Math.floor(min / (24 * 60))
  return `${days} day${days > 1 ? 's' : ''}`
}

export const initials = (name) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('')
