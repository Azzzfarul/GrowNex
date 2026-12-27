import { NavLink, useLocation } from 'react-router-dom'
import Icon from '../ui/Icon'
import { useTheme } from '../../context/ThemeContext'
import { useAuth } from '../../context/AuthContext'

const nav = [
  { to: '/dashboard', label: 'Dashboard', icon: 'space_dashboard' },
  { to: '/plants',    label: 'Plants',    icon: 'potted_plant' },
  { to: '/analytics', label: 'Analytics', icon: 'monitoring' },
  { to: '/devices',   label: 'Devices',   icon: 'router' },
  { to: '/help',      label: 'Help',      icon: 'support_agent', inProfile: true },
  { to: '/profile',   label: 'Profile',   icon: 'account_circle' },
]

// M3 navigation bar on phones (below sm), rail below lg, standard navigation drawer from lg up (styles:
// .nav-item in index.css). The bar has the mobile app's five tabs; `inProfile` pages are rows on Profile there.
// No FAB: creating a zone isn't the main action of most pages; it lives on the Plants page.
export default function Sidebar() {
  const { theme, setTheme } = useTheme()
  const { isAdmin } = useAuth()
  const { pathname } = useLocation()
  const items = isAdmin ? [...nav, { to: '/admin', label: 'Admin', icon: 'admin_panel_settings', inProfile: true }] : nav
  const dark = theme === 'dark'
  const underProfile = items.some((i) => i.inProfile && pathname.startsWith(i.to))
  return (
    <aside className="shrink-0 sm:w-20 lg:w-64 sm:flex flex-col items-center lg:items-stretch sm:py-4 lg:px-3">
      <div className="h-12 shrink-0 hidden sm:flex items-center gap-2 lg:px-4 mb-6">
        <Icon name="eco" filled className="text-primary" size={28} />
        <span className="hidden lg:inline text-title-lg text-on-surface">GrowNex</span>
      </div>

      <nav className="sm:flex-1 sm:min-h-0 sm:overflow-y-auto sm:-m-1 sm:p-1 flex sm:flex-col sm:gap-3 lg:gap-1">
        {items.map(({ to, label, icon, inProfile }) => {
          const parent = to === '/profile' && underProfile  // highlighted for its sub-pages, on phones only
          return (
            <NavLink key={to} to={to} className={`nav-item sm:shrink-0 ${inProfile ? 'max-sm:hidden' : ''} ${parent ? 'max-sm:text-on-surface' : ''}`}>
              {({ isActive }) => (
                <>
                  <span className={`nav-pill ${parent ? 'max-sm:bg-secondary-container max-sm:text-on-secondary-container' : ''}`}>
                    <Icon name={icon} filled={isActive} className={parent ? 'max-sm:icon-fill' : ''} />
                  </span>
                  {label}
                </>
              )}
            </NavLink>
          )
        })}
      </nav>

      <button
        onClick={() => setTheme(dark ? 'light' : 'dark')}
        className="icon-btn tip-up lg:ml-2 max-sm:hidden"
        aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
        data-tip={dark ? 'Light theme' : 'Dark theme'}
      >
        <Icon name={dark ? 'light_mode' : 'dark_mode'} />
      </button>
    </aside>
  )
}
