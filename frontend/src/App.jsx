import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router'
import { AuthProvider, useAuth } from '@/auth/AuthContext'
import { ROLES } from '@/auth/roles'
import { RequireRole } from '@/routes/RequireRole'
import { AppShell } from '@/layouts/AppShell'
import { LoginPage } from '@/pages/common/LoginPage'
import { ComingSoon } from '@/pages/common/ComingSoon'
import { ReceptionDashboard } from '@/pages/reception/ReceptionDashboard'
import { VisitorLogPage } from '@/pages/reception/VisitorLogPage'
import { WalkInPage } from '@/pages/reception/WalkInPage'
import { HostHome } from '@/pages/host/HostHome'
import { HostListPage } from '@/pages/host/HostListPage'
import { HostAlertSettings } from '@/pages/host/HostAlertSettings'
import { HostDecisionPage } from '@/pages/host/HostDecisionPage'
import { UsersPage } from '@/pages/admin/UsersPage'
import { SitesPage } from '@/pages/admin/SitesPage'
import { PoliciesPage } from '@/pages/admin/PoliciesPage'
import { AuditPage } from '@/pages/admin/AuditPage'
import { DepartmentPage } from '@/pages/host/DepartmentPage'
import { AdminHomePage } from '@/pages/admin/AdminHomePage'
import { ListsPage } from '@/pages/admin/ListsPage'
import { NotificationsPage } from '@/pages/admin/NotificationsPage'
import { AdminSettingsPage } from '@/pages/admin/AdminSettingsPage'
import { ExceptionsPage } from '@/pages/reception/ExceptionsPage'
import { ReportsPage } from '@/pages/reception/ReportsPage'
import { GateSettingsPage } from '@/pages/reception/GateSettingsPage'
import { MusterPage } from '@/pages/emergency/MusterPage'
import { EvacuationPage } from '@/pages/emergency/EvacuationPage'
import { NotFoundPage } from '@/pages/common/NotFoundPage'
import { DeliveryPage } from '@/pages/visitor/forms/DeliveryPage'
import { GateDepositPage } from '@/pages/visitor/forms/GateDepositPage'
import { GroupPage } from '@/pages/visitor/forms/GroupPage'
import { ContractorPage } from '@/pages/visitor/forms/ContractorPage'
import { ManagePage } from '@/pages/visitor/ManagePage'
import { MyVisitsPage } from '@/pages/visitor/MyVisitsPage'
import { HostGoodsPage } from '@/pages/host/HostGoodsPage'
import { GateGoodsPage } from '@/pages/reception/GateGoodsPage'
import { ContractorCheckPage } from '@/pages/reception/ContractorCheckPage'
import { SearchPage } from '@/pages/reception/SearchPage'
import { DirectorySyncPage } from '@/pages/admin/DirectorySyncPage'
import { GuardLayout } from '@/pages/guard/GuardLayout'
import { GuardSignInPage } from '@/pages/guard/GuardSignInPage'
import { GuardScanPage } from '@/pages/guard/GuardScanPage'
import { GuardEntryPage } from '@/pages/guard/GuardEntryPage'
import { GuardExitPage } from '@/pages/guard/GuardExitPage'
import { GuardInsidePage } from '@/pages/guard/GuardInsidePage'
import { HostRaisePage } from '@/pages/host/HostRaisePage'
import { VisitorSessionProvider } from '@/pages/visitor/VisitorSession'
import { VisitorLayout } from '@/pages/visitor/VisitorLayout'
import { WelcomePage } from '@/pages/visitor/WelcomePage'
import { RegisterPage } from '@/pages/visitor/RegisterPage'
import { MyPassPage } from '@/pages/visitor/MyPassPage'

/** V10 by id: /visit/pass/:id opens the same pass page for that request. */
function PassById() {
  const { id } = useParams()
  return <Navigate to={`/visit/pass?id=${encodeURIComponent(id)}`} replace />
}

function HomeRedirect() {
  const { user } = useAuth()
  return <Navigate to={user ? ROLES[user.role].home : '/login'} replace />
}

/**
 * Builds the guarded route tree for one portal: its home page, the built pages in `pages`
 * (path -> element; paths outside the nav are added too), and placeholders for the rest of its nav.
 */
function portalRoutes(role, homeElement, pages = {}) {
  const { home, nav } = ROLES[role]
  return (
    <Route key={role} element={<RequireRole role={role} />}>
      <Route element={<AppShell />}>
        <Route path={home} element={homeElement} />
        {nav
          .filter((item) => item.to !== home)
          .map((item) => (
            <Route key={item.to} path={item.to} element={pages[item.to] ?? <ComingSoon title={item.label} />} />
          ))}
        {Object.entries(pages)
          .filter(([path]) => !nav.some((item) => item.to === path))
          .map(([path, element]) => (
            <Route key={path} path={path} element={element} />
          ))}
      </Route>
    </Route>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          {portalRoutes('reception', <ReceptionDashboard />, {
            '/reception/register': <WalkInPage />,
            '/reception/log': <VisitorLogPage />,
            '/reception/goods': <GateGoodsPage />,
            '/reception/contractor': <ContractorCheckPage />,
            '/reception/contractor/:id': <ContractorCheckPage />,
            '/reception/search': <SearchPage />,
            '/reception/exceptions': <ExceptionsPage />,
            '/reception/reports': <ReportsPage />,
            '/reception/settings': <GateSettingsPage />,
          })}
          {portalRoutes('admin', <AdminHomePage />, {
            '/admin/lists': <ListsPage />,
            '/admin/notifications': <NotificationsPage />,
            '/admin/settings': <AdminSettingsPage />,
            '/admin/search': <SearchPage />,
            '/admin/users': <UsersPage />,
            '/admin/sites': <SitesPage />,
            '/admin/policies': <PoliciesPage />,
            '/admin/directory': <DirectorySyncPage />,
            '/admin/audit': <AuditPage />,
          })}
          {portalRoutes('host', <HostHome />, {
            '/host/approvals': <HostListPage view="approvals" />,
            '/host/visits': <HostListPage view="visits" />,
            '/host/department': <DepartmentPage />,
            '/host/goods': <HostGoodsPage />,
            '/host/raise': <HostRaisePage />,
            '/host/raise/delivery': <VisitorSessionProvider><DeliveryPage hostRaised /></VisitorSessionProvider>,
            '/host/raise/gate-deposit': <VisitorSessionProvider><GateDepositPage hostRaised /></VisitorSessionProvider>,
            '/host/raise/contractor': <VisitorSessionProvider><ContractorPage hostRaised /></VisitorSessionProvider>,
            '/host/settings': <HostAlertSettings />,
          })}
          {/* Visitor portal is public: visitors sign in with mobile OTP inside the flow, not staff login. */}
          <Route element={<VisitorLayout />}>
            <Route path="/visit" element={<WelcomePage />} />
            <Route path="/visit/register" element={<RegisterPage />} />
            <Route path="/visit/pass" element={<MyPassPage />} />
            <Route path="/visit/pass/:id" element={<PassById />} />
            <Route path="/visit/my" element={<MyVisitsPage />} />
            <Route path="/visit/register/delivery" element={<DeliveryPage />} />
            <Route path="/visit/register/gate-deposit" element={<GateDepositPage />} />
            <Route path="/visit/register/group" element={<GroupPage />} />
            <Route path="/visit/register/contractor" element={<ContractorPage />} />
            <Route path="/visit/manage/:id" element={<ManagePage />} />
            {/* Host's email Approve / Reject link: the link is the credential, no staff sign-in. */}
            <Route path="/host/decision" element={<HostDecisionPage />} />
          </Route>
          {/* Guard app (separate PWA entry, same codebase): full-screen, big buttons, reception role. */}
          <Route path="/guard" element={<GuardSignInPage />} />
          <Route element={<RequireRole role="reception" />}>
            <Route element={<GuardLayout />}>
              <Route path="/guard/scan" element={<GuardScanPage />} />
              <Route path="/guard/visit/:id" element={<GuardEntryPage />} />
              <Route path="/guard/exit" element={<GuardExitPage />} />
              <Route path="/guard/exit/:id" element={<GuardExitPage />} />
              <Route path="/guard/inside" element={<GuardInsidePage />} />
            </Route>
          </Route>
          {portalRoutes('emergency', <MusterPage />, {
            '/emergency/evacuation': <EvacuationPage />,
          })}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
