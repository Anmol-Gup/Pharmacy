import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ErrorState, Loading } from '../../components/ui'
import { fail, loadMedicines, loadMyPharmacy, type Medicine, type Pharmacy, type StockUpdate } from '../../lib/data'
import { databaseActions } from '../../lib/actions'
import { publicPath, supabase } from '../../lib/supabase'
import Login from '../Login'
import { Dashboard } from './Dashboard'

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
  return <Signed key={session.user.id} userId={session.user.id} email={session.user.email ?? ''} />
}

const signOut = () => supabase.auth.signOut({ scope: 'local' })

function Signed({ userId, email }: { userId: string; email: string }) {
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
    <Dashboard
      data={{ ...data, pharmacy, base: '/admin', actions: databaseActions(pharmacy), reload }}
      subtitle={`Owner dashboard${pharmacy.is_demo ? ' · DEMO DATA' : ''}`}
      message={message}
      setMessage={setMessage}
      banner={error && <ErrorState message={error} onRetry={reload} />}
      buttons={
        <>
          <Link className="btn btn-outline" to={publicPath(pharmacy.slug)} target="_blank">View public page</Link>
          <button className="btn btn-outline" onClick={signOut}>Sign out</button>
        </>
      }
    />
  )
}
