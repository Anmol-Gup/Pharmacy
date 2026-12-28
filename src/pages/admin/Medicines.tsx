import { useState } from 'react'
import { Link } from 'react-router-dom'
import { StockFilters, useStockFilters } from '../../components/StockFilters'
import { Confirm, Empty, Field, Modal, Notice, Pagination, usePaged } from '../../components/ui'
import { fail, type Medicine } from '../../lib/data'
import { formatMoney } from '../../lib/format'
import { downloadCsv, toPayload } from '../../lib/import'
import { supabase } from '../../lib/supabase'
import { checkMedicine, MEDICINE_FIELDS, type Errors, type MedicineInput } from '../../lib/validate'
import { useAdmin } from './Layout'

export default function Medicines() {
  const { pharmacy, medicines, reload, notify } = useAdmin()
  const filters = useStockFilters(medicines)
  const paged = usePaged(filters.rows, filters.key)
  const [editing, setEditing] = useState<Medicine | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Medicine | null>(null)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const hospital = pharmacy.hospital_mode
  const unpriced = hospital ? medicines.filter((m) => m.ptr === null).length : 0

  async function toggle(m: Medicine) {
    setBusyId(m.id)
    setError('')
    try {
      fail((await supabase.rpc('set_availability', { medicine: m.id, is_available: !m.available })).error)
      await reload()
    } catch (e) {
      setError((e as Error).message)
    }
    setBusyId('')
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Medicine stock</h1>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-outline" disabled={!medicines.length} onClick={() => downloadCsv('stock.csv', medicines, hospital)}>
            Export CSV
          </button>
          <Link className="btn btn-outline" to="/admin/import">Bulk upload</Link>
          <button className="btn btn-primary" onClick={() => setEditing('new')}>Add medicine</button>
        </div>
      </div>
      {unpriced > 0 && <Notice tone="warning">{unpriced} medicine(s) have no PTR/PTC. Edit them to add prices.</Notice>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

      <div className="card">
        {medicines.length === 0 ? (
          <Empty title="No medicines yet">Add your first medicine or upload a file.</Empty>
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
                    <th>Medicine</th>
                    <th>Generic / manufacturer</th>
                    <th>Category</th>
                    {hospital && <th>PTR / PTC</th>}
                    <th>Availability</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.visible.map((m) => (
                    <tr key={m.id}>
                      <td data-label="Medicine">
                        <span>
                          <span className="block font-semibold">{m.name}</span>
                          <span className="block text-slate-500">{m.brand}</span>
                        </span>
                      </td>
                      <td data-label="Generic">
                        <span>
                          <span className="block">{m.generic_name}</span>
                          <span className="block text-slate-500">{m.manufacturer}</span>
                        </span>
                      </td>
                      <td data-label="Category">{m.category}</td>
                      {hospital && <td data-label="PTR / PTC">{formatMoney(m.ptr)} / {formatMoney(m.ptc)}</td>}
                      <td data-label="Availability">
                        <button
                          role="switch"
                          aria-checked={m.available}
                          aria-label={`${m.name} available`}
                          disabled={busyId === m.id}
                          onClick={() => toggle(m)}
                          className={`min-h-9 cursor-pointer whitespace-nowrap rounded-full border px-3 text-xs font-semibold disabled:opacity-50 ${m.available ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-red-300 bg-red-50 text-red-800'}`}
                        >
                          {m.available ? 'Available' : 'Out of Stock'}
                        </button>
                      </td>
                      <td data-label="Actions">
                        <span className="whitespace-nowrap">
                          <button className="btn-link" aria-label={`Edit ${m.name}`} onClick={() => setEditing(m)}>Edit</button>
                          <button className="btn-link text-red-700" aria-label={`Delete ${m.name}`} onClick={() => setDeleting(m)}>Delete</button>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <Pagination {...paged} />
          </>
        )}
      </div>

      {editing && (
        <MedicineForm
          medicine={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async (message) => {
            await reload()
            setEditing(null)
            notify(message)
          }}
        />
      )}
      {deleting && (
        <Confirm
          title="Delete medicine?"
          message={`${deleting.name} (${deleting.brand}) will be removed from your public page. This cannot be undone.`}
          action="Delete"
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            fail((await supabase.rpc('delete_medicine', { medicine: deleting.id })).error)
            await reload()
            notify(`${deleting.name} deleted.`)
          }}
        />
      )}
    </>
  )
}

function MedicineForm({ medicine, onClose, onSaved }: { medicine: Medicine | null; onClose: () => void; onSaved: (m: string) => Promise<void> }) {
  const { pharmacy, medicines } = useAdmin()
  const hospital = pharmacy.hospital_mode
  const [form, setForm] = useState<MedicineInput>({
    name: medicine?.name ?? '',
    brand: medicine?.brand ?? '',
    generic_name: medicine?.generic_name ?? '',
    manufacturer: medicine?.manufacturer ?? '',
    category: medicine?.category ?? '',
    available: medicine?.available ?? true,
    ptr: medicine?.ptr?.toString() ?? '',
    ptc: medicine?.ptc?.toString() ?? '',
  })
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)
  const set = (key: keyof MedicineInput, value: string | boolean) => setForm((f) => ({ ...f, [key]: value }))
  const categories = [...new Set(medicines.map((m) => m.category))].sort()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const found = checkMedicine(form, hospital)
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true)
    try {
      const { error } = await supabase.rpc('save_medicines', {
        items: [{ ...toPayload(form, hospital), id: medicine?.id }],
        src: medicine ? 'edit' : 'add',
      })
      fail(error)
      await onSaved(`${form.name.trim()} ${medicine ? 'updated' : 'added'}.`)
    } catch (err) {
      setErrors({ form: (err as Error).message })
      setBusy(false)
    }
  }

  return (
    <Modal title={medicine ? 'Edit medicine' : 'Add medicine'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        {MEDICINE_FIELDS.map(([key, label]) => (
          <Field key={key} label={label} error={errors[key]}>
            {(a) => (
              <input {...a} className="input" list={key === 'category' ? 'categories' : undefined} value={form[key]} onChange={(e) => set(key, e.target.value)} />
            )}
          </Field>
        ))}
        <datalist id="categories">
          {categories.map((c) => <option key={c} value={c} />)}
        </datalist>
        <Field label="Availability">
          {(a) => (
            <select {...a} className="input" value={form.available ? 'yes' : 'no'} onChange={(e) => set('available', e.target.value === 'yes')}>
              <option value="yes">Available</option>
              <option value="no">Out of Stock</option>
            </select>
          )}
        </Field>
        {hospital &&
          ([['ptr', 'Purchase Price (PTR) ₹'], ['ptc', 'Patient Price (PTC) ₹']] as const).map(([key, label]) => (
            <Field key={key} label={label} error={errors[key]}>
              {(a) => <input {...a} className="input" inputMode="decimal" value={form[key]} onChange={(e) => set(key, e.target.value)} />}
            </Field>
          ))}
        {errors.form && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{errors.form}</p>}
        <div className="flex justify-end gap-3 sm:col-span-2">
          <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save medicine'}</button>
        </div>
      </form>
    </Modal>
  )
}
