// The header and tabs shared by the signed-in dashboard and the private demo.
import type { ReactNode } from 'react'
import { NavLink, Outlet, useOutletContext } from 'react-router-dom'
import { Notice } from '../../components/ui'
import type { Actions } from '../../lib/actions'
import type { Medicine, Pharmacy, StockUpdate } from '../../lib/data'
import { stockDue } from '../../lib/format'

export type AdminData = {
  pharmacy: Pharmacy
  medicines: Medicine[]
  history: StockUpdate[]
  actions: Actions
  /** "/admin", or "/demo/owner" for the browser-only demo. */
  base: '/admin' | '/demo/owner'
  reload: () => Promise<void>
  /** Shows a success message at the top of the dashboard. */
  notify: (message: string) => void
}
export const useAdmin = () => useOutletContext<AdminData>()

const TABS = [
  ['', 'Overview'],
  ['/profile', 'Profile'],
  ['/medicines', 'Medicines'],
  ['/import', 'Bulk upload'],
  ['/qr', 'QR code'],
]

export function Dashboard(props: {
  data: Omit<AdminData, 'notify'>
  subtitle: string
  buttons: ReactNode
  banner?: ReactNode
  message: string
  setMessage: (m: string) => void
  /** Changing it remounts the screen, so forms pick up replaced data. */
  version?: number
}) {
  const { data, message, setMessage } = props
  const notify = (m: string) => {
    setMessage(m)
    window.scrollTo({ top: 0 })
  }
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4">
          <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div>
              <p className="font-bold text-slate-900">{data.pharmacy.name}</p>
              <p className="text-xs text-slate-500">{props.subtitle}</p>
            </div>
            <div className="flex flex-wrap gap-2">{props.buttons}</div>
          </div>
          <nav aria-label="Dashboard" className="-mb-px flex gap-1 overflow-x-auto">
            {TABS.map(([path, label]) => (
              <NavLink
                key={path}
                to={data.base + path}
                end
                onClick={() => setMessage('')}
                className={({ isActive }) =>
                  `shrink-0 border-b-2 px-3 py-2.5 text-sm font-semibold ${isActive ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`
                }
              >
                {label}
                {path === '' && stockDue(data.pharmacy.stock_updated_at) && (
                  <span className="ml-1.5 inline-block size-2 rounded-full bg-amber-500" title="Stock update due" />
                )}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main key={props.version} className="mx-auto max-w-6xl space-y-4 px-4 py-6">
        {props.banner}
        {message && <Notice tone="success">{message}</Notice>}
        <Outlet context={{ ...data, notify } satisfies AdminData} />
      </main>
    </div>
  )
}
