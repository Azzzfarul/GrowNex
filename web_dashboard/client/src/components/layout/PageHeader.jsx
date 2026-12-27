import { useNavigate } from 'react-router-dom'
import Icon from '../ui/Icon'
import NotificationBell from '../NotificationPanel'

// One header row per page: optional back button, title (+ inline tags), subtitle, actions, notifications.
// On phones the `actions` buttons show only their icon, and `filters` (wide controls) get a row of their own.
export default function PageHeader({ title, subtitle, back, filters, actions, children }) {
  const navigate = useNavigate()
  return (
    <header className="flex flex-wrap items-start sm:items-center gap-x-3 max-sm:gap-x-1 gap-y-3 pt-4 pb-5 sm:pt-6 sm:pb-6">
      {back && (
        <button onClick={() => navigate(back)} className="icon-btn text-on-surface -ml-2" aria-label="Back" data-tip="Back">
          <Icon name="arrow_back" />
        </button>
      )}
      <div className="flex-1 min-w-0 sm:min-w-[12rem] max-sm:pt-1">
        <div className="flex items-center gap-x-3 gap-y-1 sm:gap-y-3 flex-wrap">
          <h1 className="min-w-0 break-words text-headline-sm sm:text-headline-md text-on-surface">{title}</h1>
          {children}
        </div>
        {subtitle && <p className="text-body-md text-on-surface-variant mt-0.5">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-2 max-sm:contents">
        {filters && <div className="flex items-center gap-2 max-sm:order-last max-sm:w-full">{filters}</div>}
        {actions && <div className="header-actions flex items-center gap-2">{actions}</div>}
        <NotificationBell />
      </div>
    </header>
  )
}
