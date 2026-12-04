// Mock data for the reception dashboard. Replace with GET /api/reception/summary etc.

export const stats = {
  expectedToday: 28,
  currentlyInside: 8,
  pendingApprovals: 5,
  completedToday: 16,
  totalThisMonth: 412,
}

export const visitorTrend = [
  { date: '24 Nov', visitors: 12 },
  { date: '25 Nov', visitors: 19 },
  { date: '26 Nov', visitors: 16 },
  { date: '27 Nov', visitors: 23 },
  { date: '28 Nov', visitors: 20 },
  { date: '29 Nov', visitors: 27 },
  { date: '30 Nov', visitors: 33 },
]

export const recentActivity = [
  { id: 'v-1042', name: 'Amit Deshpande', purpose: 'Meeting - Project Team', time: '11:24 AM', status: 'checked_in' },
  { id: 'v-1041', name: 'Neha Kulkarni', purpose: 'Vendor Discussion', time: '10:37 AM', status: 'checked_in' },
  { id: 'v-1039', name: 'Rajiv Sharma', purpose: 'Site Visit', time: '09:55 AM', status: 'checked_out' },
  { id: 'v-1036', name: 'Sana Shaikh', purpose: 'Interview - HR', time: '09:20 AM', status: 'pending' },
]
