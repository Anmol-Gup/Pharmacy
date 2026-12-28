import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { StockFilters, useStockFilters } from '../components/StockFilters'
import { DemoBanner, Empty, ErrorState, Loading, Notice, Pagination, StockBadge, usePaged } from '../components/ui'
import { loadPublicPharmacy, type Medicine, type Pharmacy } from '../lib/data'
import { formatDate, formatMoney, stockDue } from '../lib/format'
import { photoUrl } from '../lib/supabase'

type Data = { pharmacy: Pharmacy; medicines: Medicine[] }

export default function PublicPharmacy(props: { slug?: string }) {
  const params = useParams()
  const slug = props.slug ?? params.slug ?? ''
  const [data, setData] = useState<Data | null | undefined>(undefined)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const next = await loadPublicPharmacy(slug)
      setData(next)
      setError('')
      document.title = next ? `${next.pharmacy.name}${next.pharmacy.is_demo ? ' (Demo)' : ''}` : 'Pharmacy not found'
    } catch {
      setError('We could not load this pharmacy. Check your connection and try again.')
    }
  }, [slug])

  useEffect(() => {
    setData(undefined)
    load()
    // Pick up owner changes when a visitor returns to an already open tab.
    const refresh = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [load])

  if (data === undefined)
    return <main className="mx-auto max-w-5xl p-4">{error ? <ErrorState message={error} onRetry={load} /> : <Loading label="Loading pharmacy…" />}</main>
  if (data === null)
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <Empty title="Pharmacy not found">This address does not match a published pharmacy page. Please ask at the counter.</Empty>
      </main>
    )
  return <PharmacyPage {...data} />
}

const Detail = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <dt className="text-sm text-slate-500">{label}</dt>
    <dd className="mt-0.5 font-medium break-words whitespace-pre-line text-slate-900">{children}</dd>
  </div>
)

export function PharmacyPage({ pharmacy: p, medicines }: Data) {
  const filters = useStockFilters(medicines)
  const paged = usePaged(filters.rows, filters.key)
  const photo = photoUrl(p.pharmacist_photo_path)

  return (
    <>
      {p.is_demo && <DemoBanner />}
      <header className="border-b border-slate-200">
        <div className="mx-auto max-w-5xl px-4 py-6">
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{p.name}</h1>
          <p className="mt-1 text-slate-600">{p.address}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <a className="btn btn-primary" href={`tel:${p.phone.replace(/[^+\d]/g, '')}`}>
              Call {p.phone}
            </a>
            <a className="btn btn-outline" href="#stock">
              Check medicine stock
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        {!p.published && <Notice tone="warning">Preview only. This page is not published, so customers cannot see it.</Notice>}

        <div className="grid gap-6 md:grid-cols-5">
          <section className="card md:col-span-3" aria-labelledby="info-h">
            <h2 id="info-h" className="mb-4 text-lg font-bold">Pharmacy information</h2>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Detail label="Pharmacy / firm name">{p.name}</Detail>
              <Detail label="Drug licence number(s)">{p.drug_licences.join('\n')}</Detail>
              <Detail label="Licence holder">{p.licence_holder}</Detail>
              <Detail label="Contact number">{p.phone}</Detail>
              <Detail label="Licensed premises address">{p.address}</Detail>
              <Detail label="Opening hours">{p.opening_hours}</Detail>
              {p.extra_fields.map((f) => (
                <Detail key={f.label} label={f.label}>{f.value}</Detail>
              ))}
            </dl>
          </section>

          <section className="card md:col-span-2" aria-labelledby="pharmacist-h">
            <h2 id="pharmacist-h" className="mb-4 text-lg font-bold">Registered pharmacist</h2>
            <div className="flex items-start gap-4">
              {photo ? (
                <img src={photo} alt={`Photograph of ${p.pharmacist_name || 'the pharmacist'}`} className="size-28 shrink-0 rounded-lg border border-slate-200 object-cover" />
              ) : (
                <div className="flex size-28 shrink-0 items-center justify-center rounded-lg bg-slate-100 p-2 text-center text-xs text-slate-500">
                  No photograph provided
                </div>
              )}
              <dl className="min-w-0 space-y-3">
                <Detail label="Name">{p.pharmacist_name || 'Not provided'}</Detail>
                <Detail label="State Pharmacy Council registration no.">{p.pharmacist_reg_no || 'Not provided'}</Detail>
              </dl>
            </div>
          </section>
        </div>

        <section id="stock" aria-labelledby="stock-h">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="stock-h" className="text-lg font-bold">Medicine stock</h2>
            <p className="text-sm text-slate-500">
              Last stock updated: <strong className="text-slate-700">{p.stock_updated_at ? formatDate(p.stock_updated_at) : 'Not yet updated'}</strong>
            </p>
          </div>
          {p.stock_updated_at && stockDue(p.stock_updated_at) && (
            <div className="mb-3">
              <Notice tone="warning">This list is more than a week old. Please call to confirm before visiting.</Notice>
            </div>
          )}
          {medicines.length === 0 ? (
            <Empty title="No medicines listed yet">Please call the pharmacy to check availability.</Empty>
          ) : (
            <>
              <StockFilters {...filters.props} />
              {paged.total === 0 ? (
                <Empty title="No medicines match your search">
                  <button className="btn-link" onClick={filters.clear}>Clear search and filters</button>
                </Empty>
              ) : (
                <table className="rtable">
                  <thead>
                    <tr>
                      <th>Medicine name</th>
                      <th>Brand name</th>
                      <th>Generic name</th>
                      <th>Manufacturer</th>
                      <th>Availability</th>
                      {p.hospital_mode && (
                        <>
                          <th>Purchase Price (PTR)</th>
                          <th>Patient Price (PTC)</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {paged.visible.map((m) => (
                      <tr key={m.id}>
                        <td data-label="Medicine">
                          <span className="font-semibold text-slate-900">
                            {m.name}
                            {p.is_demo && <span className="ml-2 rounded bg-amber-100 px-1.5 text-xs font-medium text-amber-900">Sample</span>}
                          </span>
                        </td>
                        <td data-label="Brand">{m.brand}</td>
                        <td data-label="Generic name">{m.generic_name}</td>
                        <td data-label="Manufacturer">{m.manufacturer}</td>
                        <td data-label="Availability"><StockBadge available={m.available} /></td>
                        {p.hospital_mode && (
                          <>
                            <td data-label="Purchase Price (PTR)">{formatMoney(m.ptr)}</td>
                            <td data-label="Patient Price (PTC)">{formatMoney(m.ptc)}</td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <Pagination {...paged} />
              <p className="mt-3 text-sm text-slate-500">Stock can change during the day. Call the pharmacy to confirm before you travel.</p>
            </>
          )}
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-50">
        <p className="mx-auto max-w-5xl px-4 py-6 text-sm text-slate-500">
          Information is provided by the pharmacy. This is a private software demo, not an official government portal. It is not
          government-approved and does not guarantee legal compliance.
        </p>
      </footer>
    </>
  )
}
