/** The five portals. Each role gets its own home route and top navigation. */
export const ROLES = {
  reception: {
    label: 'Reception',
    home: '/reception',
    nav: [
      { to: '/reception', label: 'Home', end: true },
      { to: '/reception/register', label: 'Register Visitor' },
      { to: '/reception/log', label: 'Visitor Log' },
      { to: '/reception/exceptions', label: 'Holds' },
      { to: '/reception/goods', label: 'Goods' },
      { to: '/reception/search', label: 'Search' },
      { to: '/reception/reports', label: 'Reports' },
      { to: '/reception/settings', label: 'Settings' },
    ],
  },
  admin: {
    label: 'Admin',
    home: '/admin',
    nav: [
      { to: '/admin', label: 'Home', end: true },
      { to: '/admin/users', label: 'Users & Roles' },
      { to: '/admin/sites', label: 'Sites & Gates' },
      { to: '/admin/policies', label: 'Policies' },
      { to: '/admin/directory', label: 'Directory' },
      { to: '/admin/lists', label: 'Lists' },
      { to: '/admin/notifications', label: 'Templates' },
      { to: '/admin/search', label: 'Search' },
      { to: '/admin/audit', label: 'Audit Log' },
      { to: '/admin/settings', label: 'Settings' },
    ],
  },
  host: {
    label: 'Host',
    home: '/host',
    nav: [
      { to: '/host', label: 'Home', end: true },
      { to: '/host/approvals', label: 'My Approvals' },
      { to: '/host/visits', label: 'My Visitors' },
      { to: '/host/department', label: 'Department' },
      { to: '/host/goods', label: 'Goods' },
      { to: '/host/raise', label: 'Raise for vendor' },
    ],
  },
  visitor: {
    label: 'Visitor',
    home: '/visit',
    nav: [
      { to: '/visit', label: 'Home', end: true },
      { to: '/visit/register', label: 'Register' },
      { to: '/visit/pass', label: 'My Pass' },
    ],
  },
  emergency: {
    label: 'Emergency',
    home: '/emergency',
    nav: [
      { to: '/emergency', label: 'Muster Roll', end: true },
      { to: '/emergency/evacuation', label: 'Evacuation' },
    ],
  },
}
