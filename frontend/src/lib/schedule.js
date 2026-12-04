/*
  Location-policy checks for a visit's date and time (master doc 24.1, 24.9, 25.1).
  Shared by the visitor form, the visitor reschedule and the host reschedule, so every
  path applies the same rules. The backend must re-check them (doc 20).
*/
export function localDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00`)
  d.setDate(d.getDate() + n)
  return localDate(d)
}

const toMin = (t) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

export function dateBounds(policy) {
  const today = localDate()
  return {
    min: policy.booking.sameDayAllowed ? today : addDays(today, 1),
    max: addDays(today, policy.booking.maxDaysAhead),
  }
}

/** Date, visiting hours, same-day lead time and maximum duration. Returns {date?, startTime?, endTime?}. */
export function validateSchedule(d, policy) {
  const e = {}
  const { min, max } = dateBounds(policy)
  if (!d.date) e.date = 'Select the visit date.'
  else if (d.date < min) e.date = policy.booking.sameDayAllowed ? 'The date cannot be in the past.' : 'Same-day visits are not allowed at this location. Pick a later date.'
  else if (d.date > max) e.date = `You can book up to ${policy.booking.maxDaysAhead} days ahead.`

  const open = toMin(policy.hours.start)
  const close = toMin(policy.hours.end)
  if (!d.startTime) e.startTime = 'Select a start time.'
  else if (toMin(d.startTime) < open || toMin(d.startTime) >= close) e.startTime = `Visits are allowed between ${policy.hours.start} and ${policy.hours.end}.`
  else if (d.date === localDate()) {
    const now = new Date()
    if (toMin(d.startTime) < now.getHours() * 60 + now.getMinutes() + policy.booking.minLeadMinutes) {
      e.startTime = `Same-day visits need at least ${policy.booking.minLeadMinutes} minutes' notice.`
    }
  }
  if (!d.endTime) e.endTime = 'Select an end time.'
  else if (d.startTime && toMin(d.endTime) <= toMin(d.startTime)) e.endTime = 'End time must be after the start time.'
  else if (toMin(d.endTime) > close) e.endTime = `Visits must end by ${policy.hours.end}.`
  else if (d.startTime && toMin(d.endTime) - toMin(d.startTime) > policy.maxDurationHours * 60) e.endTime = `A visit can last at most ${policy.maxDurationHours} hours.`
  return e
}
