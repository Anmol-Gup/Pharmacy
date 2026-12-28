import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Confirm, Empty, Notice, Pagination, usePaged } from '../../components/ui'
import { fail, type StockUpdate } from '../../lib/data'
import { daysUntilDue, formatDate, formatDateTime, stockDue } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import { completion } from '../../lib/validate'
import { useAdmin } from './Layout'

const SOURCES: Record<StockUpdate['source'], string> = {
  add: 'Added',
  edit: 'Edited',
  availability: 'Availability',
  delete: 'Deleted',
  bulk: 'Bulk upload',
  confirm: 'Confirmed',
}

export default function Overview() {
  const { pharmacy, medicines, history, reload, notify } = useAdmin()
  const [confirming, setConfirming] = useState(false)
  const paged = usePaged(history, '')
  const profile = completion(pharmacy)
  const available = medicines.filter((m) => m.available).length
  const due = stockDue(pharmacy.stock_updated_at)

  const stats = [
    ['Total medicines', medicines.length],
    ['Available', available],
    ['Out of stock', medicines.length - available],
    ['Last stock update', pharmacy.stock_updated_at ? formatDate(pharmacy.stock_updated_at) : 'Never'],
  ]

  return (
    <>
      {due ? (
        <Notice tone="warning">
          <strong>Weekly stock update is due.</strong> Update medicines, upload a file, or confirm that the current list is correct.
        </Notice>
      ) : (
        <Notice tone="info">Stock is up to date. Next update due in {daysUntilDue(pharmacy.stock_updated_at!)} day(s).</Notice>
      )}

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="card">
            <dt className="text-sm text-slate-500">{label}</dt>
            <dd className="mt-1 text-2xl font-bold text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card">
          <h2 className="font-bold">Profile completion: {profile.percent}%</h2>
          <progress className="mt-3 h-2 w-full accent-emerald-700" max={100} value={profile.percent} aria-label="Profile completion" />
          <p className="mt-2 text-sm text-slate-600">
            {profile.missing.length ? `Missing: ${profile.missing.join(', ')}.` : 'All standard fields are filled in.'}
          </p>
          <Link className="btn-link mt-2 inline-flex items-center px-0" to="/admin/profile">Edit profile</Link>
        </section>
        <section className="card">
          <h2 className="font-bold">Weekly stock update</h2>
          <p className="mt-2 text-sm text-slate-600">
            Checked your shelves and nothing changed? Confirm it to refresh the date customers see.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn btn-primary" disabled={!medicines.length} onClick={() => setConfirming(true)}>
              Confirm stock is current
            </button>
            <Link className="btn btn-outline" to="/admin/medicines">Update manually</Link>
            <Link className="btn btn-outline" to="/admin/import">Bulk upload</Link>
          </div>
        </section>
      </div>

      <section className="card">
        <h2 className="mb-3 font-bold">Update history</h2>
        {history.length === 0 ? (
          <Empty title="No stock updates yet" />
        ) : (
          <table className="rtable">
            <thead>
              <tr><th>When</th><th>Type</th><th>Details</th><th>Added</th><th>Updated</th><th>Removed</th></tr>
            </thead>
            <tbody>
              {paged.visible.map((h) => (
                <tr key={h.id}>
                  <td data-label="When">{formatDateTime(h.created_at)}</td>
                  <td data-label="Type">{SOURCES[h.source]}</td>
                  <td data-label="Details">{h.note}</td>
                  <td data-label="Added">{h.added}</td>
                  <td data-label="Updated">{h.updated}</td>
                  <td data-label="Removed">{h.removed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pagination {...paged} />
      </section>

      {confirming && (
        <Confirm
          title="Confirm stock is current?"
          message="Only confirm after checking your shelves. Customers will see today as the last stock update."
          action="Yes, stock is current"
          onClose={() => setConfirming(false)}
          onConfirm={async () => {
            fail((await supabase.rpc('confirm_stock')).error)
            await reload()
            notify('Stock date updated.')
          }}
        />
      )}
    </>
  )
}
