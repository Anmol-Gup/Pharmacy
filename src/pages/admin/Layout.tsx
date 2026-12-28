import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useOutletContext } from 'react-router-dom'
import { ErrorState, Loading, Notice } from '../../components/ui'
import { fail, loadMedicines, loadMyPharmacy, type Medicine, type Pharmacy, type StockUpdate } from '../../lib/data'
import { stockDue } from '../../lib/format'
import { databaseStock, type StockActions } from '../../lib/stock'
import { supabase } from '../../lib/supabase'
import Login from '../Login'

/** What the medicines screen needs. The private demo provides this without a database. */
export type StockContext = {
  pharmacy: Pharmacy
  medicines: Medicine[]
  stock: StockActions
  privateDemo: boolean
  reload: () => Promise<void>
  /** Shows a success message at the top of the dashboard. */
  notify: (message: string) => void
}
export type AdminData = StockContext & { history: StockUpdate[] }
export const useStock = () => useOutletContext<StockContext>()
export const useAdmin = () => useOutletContext<AdminData>()

export default function AdminLayout() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    document.title = 'Owner dashboard'
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  if (session === undefined) return <Loading />
  if (!session) return <Login />
  return <Dashboard key={session.user.id} userId={session.user.id} email={session.user.email ?? ''} />
}

const NAV = [
  ['/admin', 'Overview'],
  ['/admin/profile', 'Profile'],
  ['/admin/medicines', 'Medicines'],
  ['/admin/import', 'Bulk upload'],
  ['/admin/qr', 'QR code'],
]

const signOut = () => supabase.auth.signOut({ scope: 'local' })

function Dashboard({ userId, email }: { userId: string; email: string }) {
  const [data, setData] = useState<{ pharmacy: Pharmacy | null; medicines: Medicine[]; history: StockUpdate[] }>()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const reload = useCallback(async () => {
    try {
      const pharmacy = await loadMyPharmacy(userId)
      if (!pharmacy) return setData({ pharmacy, medicines: [], history: [] })
      const [medicines, history] = await Promise.all([
        loadMedicines(pharmacy.id),
        supabase.from('stock_updates').select('*').eq('pharmacy_id', pharmacy.id).order('id', { ascending: false }).limit(50),
      ])
      fail(history.error)
      setData({ pharmacy, medicines, history: history.data as StockUpdate[] })
      setError('')
    } catch (e) {
      setError(`Could not load your dashboard. ${(e as Error).message}`)
    }
  }, [userId])

  useEffect(() => {
    reload()
  }, [reload])

  if (!data)
    return (
      <main className="mx-auto max-w-5xl p-4">
        {error ? <ErrorState message={error} onRetry={reload} /> : <Loading label="Loading your pharmacy…" />}
      </main>
    )
  const { pharmacy } = data
  if (!pharmacy)
    return (
      <main className="mx-auto max-w-xl space-y-4 px-4 py-16">
        <ErrorState message={`${email} is not linked to a pharmacy. Ask your administrator to set up your pharmacy.`} />
        <button className="btn btn-outline" onClick={signOut}>Sign out</button>
      </main>
    )

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4">
          <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div>
              <p className="font-bold text-slate-900">{pharmacy.name}</p>
              <p className="text-xs text-slate-500">
                Owner dashboard{pharmacy.is_demo && ' · DEMO DATA'}
              </p>
            </div>
            <div className="flex gap-2">
              <Link className="btn btn-outline" to={`/${pharmacy.slug}`} target="_blank">View public page</Link>
              <button className="btn btn-outline" onClick={signOut}>Sign out</button>
            </div>
          </div>
          <nav aria-label="Dashboard" className="-mb-px flex gap-1 overflow-x-auto">
            {NAV.map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                end
                onClick={() => setMessage('')}
                className={({ isActive }) =>
                  `shrink-0 border-b-2 px-3 py-2.5 text-sm font-semibold ${isActive ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`
                }
              >
                {label}
                {to === '/admin' && stockDue(pharmacy.stock_updated_at) && (
                  <span className="ml-1.5 inline-block size-2 rounded-full bg-amber-500" title="Stock update due" />
                )}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-4 px-4 py-6">
        {message && <Notice tone="success">{message}</Notice>}
        {error && <ErrorState message={error} onRetry={reload} />}
        <Outlet context={{ ...data, pharmacy, stock: databaseStock, privateDemo: false, reload, notify: (m: string) => { setMessage(m); window.scrollTo({ top: 0 }) } } satisfies AdminData} />
      </main>
    </div>
  )
}
