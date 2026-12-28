import { useState } from 'react'
import { Empty, ErrorState, Loading, Pagination, usePaged } from '../../components/ui'
import { fail } from '../../lib/data'
import { downloadCsv, HEADERS, previewImport, toPayload, type ImportRow } from '../../lib/import'
import { supabase } from '../../lib/supabase'
import { useAdmin } from './Layout'

const LABELS = { new: 'New', update: 'Update', unchanged: 'No change', error: 'Error' }
const TONES = { new: 'text-brand-700', update: 'text-sky-700', unchanged: 'text-slate-500', error: 'text-red-700' }

export default function Import() {
  const { pharmacy, medicines, reload, notify } = useAdmin()
  const hospital = pharmacy.hospital_mode
  const [rows, setRows] = useState<ImportRow[] | null>(null)
  const [fileName, setFileName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<'' | 'reading' | 'importing'>('')
  const paged = usePaged(rows ?? [], fileName)
  const count = (s: ImportRow['status']) => rows?.filter((r) => r.status === s).length ?? 0

  async function pick(input: HTMLInputElement) {
    const file = input.files?.[0]
    input.value = '' // lets the same file be chosen again after fixing it
    if (!file) return
    setRows(null)
    setError('')
    setBusy('reading')
    try {
      setRows(await previewImport(file, medicines, hospital))
      setFileName(`${file.name} ${Date.now()}`)
    } catch (e) {
      setError(`Could not read ${file.name}. ${(e as Error).message}`)
    }
    setBusy('')
  }

  async function run() {
    if (!rows) return
    setBusy('importing')
    setError('')
    try {
      const { data, error } = await supabase.rpc('save_medicines', { items: rows.map((r) => toPayload(r.input, hospital)), src: 'bulk' })
      fail(error)
      await reload()
      setRows(null)
      notify(`Import complete: ${data.added} added, ${data.updated} updated, ${data.unchanged} unchanged. Stock date updated.`)
    } catch (e) {
      setError(`Nothing was imported. ${(e as Error).message}`)
    }
    setBusy('')
  }

  return (
    <>
      <h1 className="text-xl font-bold">Bulk stock upload</h1>
      <section className="card space-y-3 text-sm">
        <p>
          Upload a <strong>.csv</strong> or <strong>.xlsx</strong> file with these columns: {HEADERS.slice(0, 6).join(', ')}
          {hospital && ', PTR, PTC'}. Availability is “Available” or “Out of Stock”.
        </p>
        <p className="text-slate-500">
          Rows matching an existing medicine name, brand and manufacturer update it. Other rows are added. Nothing is deleted.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <label className="btn btn-primary has-focus-visible:outline-2 has-focus-visible:outline-sky-600">
            Choose file
            <input type="file" accept=".csv,.xlsx" className="sr-only" onChange={(e) => pick(e.target)} />
          </label>
          <button className="btn btn-outline" onClick={() => downloadCsv('stock-template.csv', medicines, hospital)}>
            Download {medicines.length ? 'current stock' : 'template'} (CSV)
          </button>
        </div>
      </section>

      {busy === 'reading' && <Loading label="Reading file…" />}
      {error && <ErrorState message={error} />}

      {rows && (
        <section className="card">
          <h2 className="font-bold">Preview</h2>
          <p role="status" className="mt-1 mb-3 text-sm text-slate-600">
            {rows.length} rows: {count('new')} new, {count('update')} updates, {count('unchanged')} unchanged, {count('error')} with errors.
          </p>
          {rows.length === 0 ? (
            <Empty title="No rows" />
          ) : (
            <table className="rtable">
              <thead>
                <tr><th>Row</th><th>Medicine</th><th>Brand</th><th>Manufacturer</th><th>Availability</th>{hospital && <th>PTR / PTC</th>}<th>Result</th></tr>
              </thead>
              <tbody>
                {paged.visible.map((r) => (
                  <tr key={r.line}>
                    <td data-label="Row">{r.line}</td>
                    <td data-label="Medicine">{r.input.name || '—'}</td>
                    <td data-label="Brand">{r.input.brand || '—'}</td>
                    <td data-label="Manufacturer">{r.input.manufacturer || '—'}</td>
                    <td data-label="Availability">{r.input.available ? 'Available' : 'Out of Stock'}</td>
                    {hospital && <td data-label="PTR / PTC">{r.input.ptr || '—'} / {r.input.ptc || '—'}</td>}
                    <td data-label="Result" className={TONES[r.status]}>
                      <strong>{LABELS[r.status]}</strong>
                      {r.errors.length > 0 && <span className="block">{r.errors.join(' ')}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <Pagination {...paged} />
          {count('error') > 0 && (
            <p className="mt-3 text-sm text-red-700">Fix the rows marked Error in your file and choose it again. Nothing is imported until every row is valid.</p>
          )}
          <div className="mt-4 flex gap-3">
            <button className="btn btn-primary" disabled={!!busy || count('error') > 0} onClick={run}>
              {busy === 'importing' ? 'Importing…' : `Import ${rows.length} rows`}
            </button>
            <button className="btn btn-outline" disabled={!!busy} onClick={() => setRows(null)}>Cancel</button>
          </div>
        </section>
      )}
    </>
  )
}
