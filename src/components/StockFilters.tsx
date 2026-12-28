import { useMemo, useState } from 'react'
import type { Medicine } from '../lib/data'

export function useStockFilters(medicines: Medicine[]) {
  const [query, setQuery] = useState('')
  const [availability, setAvailability] = useState('all')
  const [category, setCategory] = useState('all')
  const categories = useMemo(() => [...new Set(medicines.map((m) => m.category))].sort(), [medicines])
  // A category can disappear after an edit or delete.
  const active = categories.includes(category) ? category : 'all'
  const q = query.trim().toLowerCase()
  const rows = medicines.filter(
    (m) =>
      (!q || [m.name, m.brand, m.generic_name].some((v) => v.toLowerCase().includes(q))) &&
      (availability === 'all' || m.available === (availability === 'available')) &&
      (active === 'all' || m.category === active),
  )
  return {
    rows,
    key: `${q}|${availability}|${active}`,
    props: { query, setQuery, availability, setAvailability, category: active, setCategory, categories },
    clear: () => {
      setQuery('')
      setAvailability('all')
      setCategory('all')
    },
  }
}

export function StockFilters(p: ReturnType<typeof useStockFilters>['props']) {
  return (
    <div className="mb-4 space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          className="input"
          aria-label="Search medicines by name or brand"
          placeholder="Search by medicine, brand or generic name"
          value={p.query}
          onChange={(e) => p.setQuery(e.target.value)}
        />
        <select className="input sm:w-52" aria-label="Filter by availability" value={p.availability} onChange={(e) => p.setAvailability(e.target.value)}>
          <option value="all">All availability</option>
          <option value="available">Available</option>
          <option value="out">Out of Stock</option>
        </select>
      </div>
      <div role="group" aria-label="Filter by category" className="flex gap-2 overflow-x-auto pb-1">
        {['all', ...p.categories].map((c) => (
          <button
            key={c}
            aria-pressed={p.category === c}
            onClick={() => p.setCategory(c)}
            className={`min-h-9 shrink-0 cursor-pointer rounded-full border px-3 text-sm font-medium ${p.category === c ? 'border-sky-700 bg-sky-700 text-white' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}
          >
            {c === 'all' ? 'All categories' : c}
          </button>
        ))}
      </div>
    </div>
  )
}
