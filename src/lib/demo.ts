// The browser-only copy behind /demo. Nothing here writes to the database.
import type { Actions, MedicinePayload } from './actions'
import { loadPublicPharmacy, type Medicine, type Pharmacy, type StockUpdate } from './data'

const SLUG = 'sharma'
const KEY = 'owner-demo-v2'
const DAY = 86_400_000

export type Copy = { savedAt: number; pharmacy: Pharmacy; medicines: Medicine[]; history: StockUpdate[] }

// Visitors cannot read prices unless hospital mode is on, so the demo brings its own for when it is switched on.
const SAMPLE_PRICES: Record<string, [number, number]> = {
  'Demofen 400 mg Tablet': [18, 24],
  'Testacet 500 mg Tablet': [12, 16.5],
  'Mockcillin 250 mg Capsule': [46, 58],
  'Samplezith 500 mg Tablet': [72, 94],
  'Fictirizine 10 mg Tablet': [9, 13],
  'Demoprazole 20 mg Capsule': [31, 42],
  'Testformin 500 mg Tablet': [22, 29],
  'Mocklodipine 5 mg Tablet': [19, 27],
  'Samplyte ORS Sachet': [15, 21],
  'Demovit D3 Sachet': [28, 36],
}

export function stored(): Copy | null {
  try {
    const copy = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Copy | null
    return copy && Date.now() - copy.savedAt < DAY ? copy : null
  } catch {
    return null
  }
}

export function keep(copy: Copy) {
  try {
    localStorage.setItem(KEY, JSON.stringify(copy))
  } catch {
    // Storage can be blocked or full. The demo still works until the page is reloaded.
  }
}

export async function freshCopy(): Promise<Copy | null> {
  const data = await loadPublicPharmacy(SLUG)
  if (!data) return null
  const medicines = data.medicines.map((m) => {
    const [ptr, ptc] = SAMPLE_PRICES[m.name] ?? [null, null]
    return { ...m, ptr: m.ptr ?? ptr, ptc: m.ptc ?? ptc }
  })
  const since = data.pharmacy.stock_updated_at ?? new Date().toISOString()
  return {
    savedAt: Date.now(),
    pharmacy: data.pharmacy,
    medicines,
    history: [{ id: 1, source: 'bulk', note: 'Demo data loaded', added: medicines.length, updated: 0, removed: 0, created_at: since }],
  }
}

const identity = (m: { name: string; brand: string; manufacturer: string }) =>
  [m.name, m.brand, m.manufacturer].join('|').toLowerCase()
const byName = (list: Medicine[]) => [...list].sort((a, b) => a.name.localeCompare(b.name))
const newId = () => `demo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const readAsDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(new Error('Could not read the image.'))
    reader.readAsDataURL(blob)
  })

export function forget() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nothing was stored.
  }
}

/** The same rules as the database functions, applied to the local copy. */
export function demoActions(get: () => Copy, set: (next: Copy) => void): Actions {
  function record(medicines: Medicine[], source: StockUpdate['source'], note: string, counts: Partial<StockUpdate> = {}) {
    const copy = get()
    const created_at = new Date().toISOString()
    const entry = { id: (copy.history[0]?.id ?? 0) + 1, source, note, added: 0, updated: 0, removed: 0, ...counts, created_at }
    set({
      ...copy,
      medicines: byName(medicines),
      pharmacy: { ...copy.pharmacy, stock_updated_at: created_at },
      history: [entry, ...copy.history].slice(0, 50),
    })
  }
  const find = (id: string) => {
    const medicine = get().medicines.find((m) => m.id === id)
    if (!medicine) throw new Error('That medicine no longer exists.')
    return medicine
  }
  // Blank prices never erase existing ones.
  const merge = (old: Medicine | undefined, { ptr, ptc, ...item }: MedicinePayload, id: string): Medicine => ({
    ...item,
    id,
    ptr: ptr ?? old?.ptr ?? null,
    ptc: ptc ?? old?.ptc ?? null,
  })

  return {
    async save({ id, ...item }) {
      const { medicines } = get()
      if (medicines.some((m) => m.id !== id && identity(m) === identity(item)))
        throw new Error('A medicine with this name, brand and manufacturer already exists.')
      if (id) record(medicines.map((m) => (m.id === id ? merge(find(id), item, id) : m)), 'edit', item.name, { updated: 1 })
      else record([...medicines, merge(undefined, item, newId())], 'add', item.name, { added: 1 })
    },
    async setAvailability(id, available) {
      const { name } = find(id)
      record(
        get().medicines.map((m) => (m.id === id ? { ...m, available } : m)),
        'availability',
        `${name} marked ${available ? 'available' : 'out of stock'}`,
        { updated: 1 },
      )
    },
    async remove(id) {
      const { name } = find(id)
      record(get().medicines.filter((m) => m.id !== id), 'delete', name, { removed: 1 })
    },
    async confirmStock() {
      record(get().medicines, 'confirm', 'Stock checked, no changes')
    },
    async importRows(items) {
      const list = [...get().medicines]
      const result = { added: 0, updated: 0, unchanged: 0 }
      for (const item of items) {
        const at = list.findIndex((m) => identity(m) === identity(item))
        if (at < 0) {
          list.push(merge(undefined, item, newId()))
          result.added++
          continue
        }
        const next = merge(list[at], item, list[at].id)
        const same = (Object.keys(next) as (keyof Medicine)[]).every((k) => next[k] === list[at][k])
        list[at] = next
        result[same ? 'unchanged' : 'updated']++
      }
      record(list, 'bulk', `${items.length} rows uploaded`, { added: result.added, updated: result.updated })
      return result
    },
    async saveProfile(patch, photo) {
      const path = photo.blob ? await readAsDataUrl(photo.blob) : photo.remove ? null : get().pharmacy.pharmacist_photo_path
      const copy = get()
      set({ ...copy, pharmacy: { ...copy.pharmacy, ...patch, pharmacist_photo_path: path } })
    },
  }
}
