import Papa from 'papaparse'
import type { Medicine } from './data'
import { checkMedicine, type MedicineInput } from './validate'

export const HEADERS = ['Medicine Name', 'Brand Name', 'Generic Name', 'Manufacturer', 'Category', 'Availability', 'PTR', 'PTC']
const KEYS = ['name', 'brand', 'generic_name', 'manufacturer', 'category', 'available', 'ptr', 'ptc'] as const
export const MAX_ROWS = 2000
const MAX_BYTES = 2 * 1024 * 1024

export type ImportRow = {
  line: number
  input: MedicineInput
  status: 'new' | 'update' | 'unchanged' | 'error'
  errors: string[]
}

async function readCells(file: File): Promise<string[][]> {
  if (file.size > MAX_BYTES) throw new Error('The file is larger than 2 MB.')
  const ext = file.name.split('.').pop()?.toLowerCase()
  if (ext === 'csv') {
    const result = Papa.parse<string[]>((await file.text()).replace(/^﻿/, ''), { skipEmptyLines: 'greedy' })
    const broken = result.errors.find((e) => e.type === 'Quotes')
    if (broken) throw new Error(`The CSV has an unclosed quote near row ${(broken.row ?? 0) + 1}.`)
    return result.data
  }
  if (ext === 'xlsx') {
    const { readSheet } = await import('read-excel-file/browser')
    const rows = await readSheet(file)
    return rows.map((r) => r.map((c) => (c === null || c === undefined ? '' : String(c))))
  }
  throw new Error('Choose a .csv or .xlsx file. Save older .xls files as .xlsx first.')
}

const identity = (m: { name: string; brand: string; manufacturer: string }) =>
  [m.name, m.brand, m.manufacturer].map((v) => v.trim().toLowerCase()).join('|')

export async function previewImport(file: File, existing: Medicine[], hospital: boolean): Promise<ImportRow[]> {
  const cells = await readCells(file)
  if (cells.length < 2) throw new Error('The file has no medicine rows below the header.')
  const header = cells[0].map((h) => h.trim().toLowerCase())
  const column = HEADERS.map((h) => header.indexOf(h.toLowerCase()))
  const missing = HEADERS.filter((_, i) => i < 6 && column[i] < 0)
  if (missing.length) throw new Error(`Missing column(s): ${missing.join(', ')}.`)

  const body = cells.slice(1).map((r, i) => ({ r, line: i + 2 })).filter(({ r }) => r.some((c) => c.trim()))
  if (!body.length) throw new Error('The file has no medicine rows below the header.')
  if (body.length > MAX_ROWS) throw new Error(`Upload at most ${MAX_ROWS} rows at a time.`)

  const known = new Map(existing.map((m) => [identity(m), m]))
  const seen = new Set<string>()
  return body.map(({ r, line }) => {
    const get = (i: number) => (column[i] < 0 ? '' : (r[column[i]] ?? '').trim())
    const raw = Object.fromEntries(KEYS.map((k, i) => [k, get(i)])) as Record<(typeof KEYS)[number], string>
    const availability = raw.available.toLowerCase().replace(/[^a-z]/g, '')
    const available = ['available', 'yes', 'instock'].includes(availability)
    const input: MedicineInput = { ...raw, available }
    const match = known.get(identity(input))
    const errors = Object.values(checkMedicine(input, hospital && !match))
    if (!available && !['outofstock', 'no'].includes(availability)) errors.push('Availability must be "Available" or "Out of Stock".')
    const key = identity(input)
    if (seen.has(key)) errors.push('Duplicate of an earlier row in this file.')
    seen.add(key)

    let status: ImportRow['status'] = errors.length ? 'error' : match ? 'update' : 'new'
    if (status === 'update' && match) {
      const same =
        (['name', 'brand', 'generic_name', 'manufacturer', 'category', 'available'] as const).every((k) => match[k] === input[k]) &&
        (!hospital || !input.ptr || (match.ptr === Number(input.ptr) && match.ptc === Number(input.ptc)))
      if (same) status = 'unchanged'
    }
    return { line, input, status, errors }
  })
}

export const toPayload = (m: MedicineInput, hospital: boolean) => ({
  name: m.name.trim(),
  brand: m.brand.trim(),
  generic_name: m.generic_name.trim(),
  manufacturer: m.manufacturer.trim(),
  category: m.category.trim(),
  available: m.available,
  ptr: hospital && m.ptr.trim() ? Number(m.ptr) : null,
  ptc: hospital && m.ptc.trim() ? Number(m.ptc) : null,
})

// Leading =, +, - or @ would run as a formula when the file is opened in Excel.
const safeCell = (v: unknown) => (/^[=+\-@\t\r]/.test(String(v)) ? `'${v}` : String(v))

export function downloadCsv(filename: string, medicines: Medicine[], hospital: boolean) {
  const columns = hospital ? HEADERS : HEADERS.slice(0, 6)
  const rows = medicines.map((m) =>
    [m.name, m.brand, m.generic_name, m.manufacturer, m.category, m.available ? 'Available' : 'Out of Stock', ...(hospital ? [m.ptr ?? '', m.ptc ?? ''] : [])].map(safeCell),
  )
  const url = URL.createObjectURL(new Blob(['﻿' + Papa.unparse([columns, ...rows])], { type: 'text/csv' }))
  Object.assign(document.createElement('a'), { href: url, download: filename }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
