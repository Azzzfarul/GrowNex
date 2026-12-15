import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import ZoneDetailPage from './pages/ZoneDetailPage'
import DeviceDetailPage from './pages/DeviceDetailPage'
import DashboardPage from './pages/DashboardPage'
import AnalyticsPage from './pages/AnalyticsPage'
import PlantsPage from './pages/PlantsPage'
import DevicesPage from './pages/DevicesPage'
import ProfilePage from './pages/ProfilePage'
import HelpPage from './pages/HelpPage'
import SupportThreadPage from './pages/SupportThreadPage'
import AdminLayout from './pages/admin/AdminLayout'
import AdminOverviewPage from './pages/admin/AdminOverviewPage'
import AdminUsersPage from './pages/admin/AdminUsersPage'
import AdminUserPage from './pages/admin/AdminUserPage'
import AdminZonesPage from './pages/admin/AdminZonesPage'
import AdminDevicesPage from './pages/admin/AdminDevicesPage'
import AdminSupportPage from './pages/admin/AdminSupportPage'
import Layout from './components/layout/Layout'

function PrivateRoute({ children }) {
  const { user } = useAuth()
  return user ? children : <Navigate to="/login" replace />
}

// The rules and server refuse non-admins anyway; this keeps them off pages that would only fail.
function AdminRoute({ children }) {
  const { isAdmin } = useAuth()
  return isAdmin ? children : <Navigate to="/dashboard" replace />
}

export default function App() {
  return (
    <ThemeProvider>
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route
            path="/"
            element={
              <PrivateRoute>
                <Layout />
              </PrivateRoute>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="plants" element={<PlantsPage />} />
            <Route path="zones/:zoneId" element={<ZoneDetailPage />} />
            <Route path="devices" element={<DevicesPage />} />
            <Route path="devices/:deviceId" element={<DeviceDetailPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="help" element={<HelpPage />} />
            <Route path="help/:id" element={<SupportThreadPage />} />
            <Route path="admin" element={<AdminRoute><AdminLayout /></AdminRoute>}>
              <Route index element={<AdminOverviewPage />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="users/:uid" element={<AdminUserPage />} />
              <Route path="zones" element={<AdminZonesPage />} />
              <Route path="devices" element={<AdminDevicesPage />} />
              <Route path="support" element={<AdminSupportPage />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
    </ThemeProvider>
  )
}
