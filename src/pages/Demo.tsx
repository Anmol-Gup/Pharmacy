// Owner demo that anyone can try. It works on a copy kept in this browser and never writes to the database.
import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useOutletContext } from 'react-router-dom'
import { ErrorState, Loading, Notice } from '../components/ui'
import { loadPublicPharmacy, type Medicine, type Pharmacy } from '../lib/data'
import type { StockActions } from '../lib/stock'
import type { StockContext } from './admin/Layout'
import { PharmacyPage } from './PublicPharmacy'

const SLUG = 'sharma'
const KEY = 'owner-demo'
const DAY = 86_400_000

type Copy = { savedAt: number; pharmacy: Pharmacy; medicines: Medicine[] }

function stored(): Copy | null {
  try {
    const copy = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Copy | null
    return copy && Date.now() - copy.savedAt < DAY ? copy : null
  } catch {
    return null
  }
}

function keep(copy: Copy) {
  try {
    localStorage.setItem(KEY, JSON.stringify(copy))
  } catch {
    // Storage can be blocked. The demo still works until the page is reloaded.
  }
}

const identity = (m: { name: string; brand: string; manufacturer: string }) =>
  [m.name, m.brand, m.manufacturer].join('|').toLowerCase()

export default function Demo() {
  const [copy, setCopy] = useState<Copy | null>(stored)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const fresh = useCallback(async () => {
    setError('')
    try {
      const data = await loadPublicPharmacy(SLUG)
      if (!data) return setError('The demo pharmacy is not available right now.')
      const next = { savedAt: Date.now(), ...data }
      keep(next)
      setCopy(next)
    } catch {
      setError('Could not load the demo. Check your connection and try again.')
    }
  }, [])

  useEffect(() => {
    document.title = 'Owner demo'
    if (!stored()) fresh()
  }, [fresh])

  if (!copy)
    return <main className="mx-auto max-w-5xl p-4">{error ? <ErrorState message={error} onRetry={fresh} /> : <Loading label="Preparing your demo…" />}</main>

  const change = (medicines: Medicine[]) => {
    const next = { ...copy, medicines, pharmacy: { ...copy.pharmacy, stock_updated_at: new Date().toISOString() } }
    keep(next)
    setCopy(next)
  }

  const stock: StockActions = {
    async save({ id, ...item }) {
      if (copy.medicines.some((m) => m.id !== id && identity(m) === identity(item)))
        throw new Error('A medicine with this name, brand and manufacturer already exists.')
      const medicine = { ...item, id: id ?? `demo-${Date.now()}` }
      change(
        (id ? copy.medicines.map((m) => (m.id === id ? medicine : m)) : [...copy.medicines, medicine]).sort((a, b) =>
          a.name.localeCompare(b.name),
        ),
      )
    },
    async setAvailability(id, available) {
      change(copy.medicines.map((m) => (m.id === id ? { ...m, available } : m)))
    },
    async remove(id) {
      change(copy.medicines.filter((m) => m.id !== id))
    },
  }

  const context: StockContext = {
    pharmacy: copy.pharmacy,
    medicines: copy.medicines,
    stock,
    privateDemo: true,
    reload: async () => {},
    notify: (m) => {
      setMessage(m)
      window.scrollTo({ top: 0 })
    },
  }

  return (
    <Outlet
      context={{
        context,
        message,
        error,
        startOver: () => {
          setMessage('')
          fresh()
        },
      }}
    />
  )
}

type Shell = { context: StockContext; message: string; error: string; startOver: () => void }

export function DemoDashboard() {
  const { context, message, error, startOver } = useOutletContext<Shell>()
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div>
            <p className="font-bold text-slate-900">{context.pharmacy.name}</p>
            <p className="text-xs text-slate-500">Owner demo · DEMO DATA</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <NavLink className="btn btn-primary" to="/demo/preview">See customer page</NavLink>
            <button className="btn btn-outline" onClick={startOver}>Start over</button>
            <Link className="btn btn-outline" to="/">Exit demo</Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-4 px-4 py-6">
        <Notice tone="info">
          <strong>Your private demo.</strong> Add, edit or delete medicines. Changes stay in this browser and nobody else sees them.
        </Notice>
        {message && <Notice tone="success">{message}</Notice>}
        {error && <ErrorState message={error} />}
        <Outlet context={context} />
      </main>
    </div>
  )
}

export function DemoPreview() {
  const { context } = useOutletContext<Shell>()
  return (
    <>
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-center gap-3 border-b border-sky-200 bg-sky-50 px-4 py-2 text-sm text-sky-900">
        <span>Preview with your demo changes. Only you can see them.</span>
        <Link className="btn btn-outline" to="/demo">Back to demo</Link>
      </div>
      <PharmacyPage pharmacy={context.pharmacy} medicines={context.medicines} />
    </>
  )
}
