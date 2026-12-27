import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import AddZoneDialog from '../AddZoneDialog'
import { NotificationsProvider } from '../../hooks/useNotifications'

// Navigation on the surface-container background (bottom bar on phones, side rail or drawer from sm up);
// page content on a rounded surface panel.
// Pages open the Add zone dialog through the outlet context (useOutletContext().openAddZone); the
// admin console passes the customer, openAddZone({ uid, email }), to create the zone for them.
export default function Layout() {
  const [addingZone, setAddingZone] = useState(null)  // { owner } while open
  // Also used directly as an onClick handler: a click event is not an owner.
  const openAddZone = (owner) => setAddingZone({ owner: owner?.uid ? owner : null })
  return (
    <NotificationsProvider>
      <div className="flex flex-col-reverse sm:flex-row h-dvh bg-surface-container">
        <Sidebar />
        <main className="flex-1 min-w-0 min-h-0 overflow-y-auto bg-surface sm:my-2 sm:mr-2 sm:rounded-3xl">
          <div className="max-w-[1400px] mx-auto px-4 sm:px-6 xl:px-10 pb-12">
            <Outlet context={{ openAddZone }} />
          </div>
        </main>
        {addingZone && <AddZoneDialog owner={addingZone.owner} onClose={() => setAddingZone(null)} />}
      </div>
    </NotificationsProvider>
  )
}
