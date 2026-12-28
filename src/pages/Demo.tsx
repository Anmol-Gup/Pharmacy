// The demo anyone can try: /demo is the customer page, /demo/owner the dashboard.
// Only a visitor who changes something gets a copy, kept in their own browser.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Outlet, useNavigate, useOutletContext } from 'react-router-dom'
import { ErrorState, Loading, Notice } from '../components/ui'
import { demoActions, forget, freshCopy, keep, stored, type Copy } from '../lib/demo'
import { Dashboard } from './admin/Dashboard'
import PublicPharmacy, { PharmacyPage } from './PublicPharmacy'

type Demo = { copy: Copy; current: () => Copy; update: (next: Copy) => void; startOver: () => Promise<void> }

export default function DemoRoot() {
  const [copy, setCopy] = useState<Copy | null>(stored)
  const [error, setError] = useState('')
  // Actions read the latest copy from here, even before React re-renders.
  const latest = useRef(copy)

  const show = useCallback((next: Copy) => {
    latest.current = next
    setCopy(next)
  }, [])
  const update = useCallback((next: Copy) => {
    keep(next)
    show(next)
  }, [show])

  const startOver = useCallback(async () => {
    setError('')
    try {
      const next = await freshCopy()
      forget()
      if (next) show(next)
      else setError('The demo pharmacy is not available right now.')
    } catch {
      setError('Could not load the demo. Check your connection and try again.')
    }
  }, [show])

  useEffect(() => {
    document.title = 'Owner demo'
    if (!latest.current) startOver()
  }, [startOver])

  if (!copy)
    return <main className="mx-auto max-w-5xl p-4">{error ? <ErrorState message={error} onRetry={startOver} /> : <Loading label="Preparing your demo…" />}</main>

  return <Outlet context={{ copy, current: () => latest.current!, update, startOver } satisfies Demo} />
}

export function DemoDashboard() {
  const { copy, current, update, startOver } = useOutletContext<Demo>()
  const [message, setMessage] = useState('')
  const navigate = useNavigate()

  return (
    <Dashboard
      data={{ ...copy, base: '/demo/owner', actions: demoActions(current, update), reload: async () => {} }}
      subtitle="Owner demo · DEMO DATA"
      version={copy.savedAt}
      message={message}
      setMessage={setMessage}
      banner={
        <Notice tone="info">
          <strong>Your private demo.</strong> Try anything. Changes stay in this browser and nobody else sees them.
        </Notice>
      }
      buttons={
        <>
          <Link className="btn btn-primary" to="/demo">See customer page</Link>
          <button
            className="btn btn-outline"
            onClick={async () => {
              setMessage('')
              await startOver()
              navigate('/demo/owner')
            }}
          >
            Start over
          </button>
          <Link className="btn btn-outline" to="/">Exit demo</Link>
        </>
      }
    />
  )
}

/** What a customer sees after scanning: the live page, or this visitor's own demo changes. */
export function DemoCustomer() {
  const [copy, setCopy] = useState(stored)
  return (
    <>
      <div className="flex flex-wrap items-center justify-center gap-3 border-b border-sky-200 bg-sky-50 px-4 py-2 text-sm text-sky-900">
        <span>{copy ? 'Showing your demo changes. Only you can see them.' : 'Are you a pharmacy owner?'}</span>
        <Link className="btn btn-outline" to="/demo/owner">Try the owner dashboard</Link>
        {copy && (
          <button
            className="btn-link"
            onClick={() => {
              forget()
              setCopy(null)
            }}
          >
            Show the original
          </button>
        )}
      </div>
      {copy ? <PharmacyPage pharmacy={copy.pharmacy} medicines={copy.medicines} /> : <PublicPharmacy slug="sharma" />}
    </>
  )
}
