import { supabase } from './supabase'

export type ExtraField = { label: string; value: string }
export type Pharmacy = {
  id: string
  slug: string
  name: string
  licence_holder: string
  address: string
  phone: string
  opening_hours: string
  drug_licences: string[]
  pharmacist_name: string
  pharmacist_reg_no: string
  pharmacist_photo_path: string | null
  extra_fields: ExtraField[]
  hospital_mode: boolean
  published: boolean
  is_demo: boolean
  stock_updated_at: string | null
}
export type Medicine = {
  id: string
  name: string
  brand: string
  generic_name: string
  manufacturer: string
  category: string
  available: boolean
  ptr: number | null
  ptc: number | null
}
export type StockUpdate = {
  id: number
  source: 'add' | 'edit' | 'availability' | 'delete' | 'bulk' | 'confirm'
  note: string
  added: number
  updated: number
  removed: number
  created_at: string
}

export const PHARMACY_COLUMNS =
  'id,slug,name,licence_holder,address,phone,opening_hours,drug_licences,pharmacist_name,pharmacist_reg_no,pharmacist_photo_path,extra_fields,hospital_mode,published,is_demo,stock_updated_at'

export function fail(error: { message: string; code?: string } | null) {
  if (!error) return
  if (error.code === '23505') throw new Error('A medicine with this name, brand and manufacturer already exists.')
  throw new Error(error.message)
}

export async function loadMedicines(pharmacyId: string): Promise<Medicine[]> {
  const rows: Medicine[] = []
  // The API returns at most 1000 rows per request.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from('medicines')
      .select('id,name,brand,generic_name,manufacturer,category,available,medicine_prices(ptr,ptc)')
      .eq('pharmacy_id', pharmacyId)
      .order('name')
      .order('id')
      .range(from, from + 999)
    fail(error)
    for (const { medicine_prices, ...m } of (data ?? []) as any[]) {
      const price = Array.isArray(medicine_prices) ? medicine_prices[0] : medicine_prices
      rows.push({ ...m, ptr: price?.ptr ?? null, ptc: price?.ptc ?? null })
    }
    if ((data?.length ?? 0) < 1000) return rows
  }
}

export async function loadPublicPharmacy(slug: string) {
  const { data, error } = await supabase.from('pharmacies').select(PHARMACY_COLUMNS).eq('slug', slug).maybeSingle()
  fail(error)
  if (!data) return null
  const pharmacy = data as unknown as Pharmacy
  return { pharmacy, medicines: await loadMedicines(pharmacy.id) }
}

export async function loadMyPharmacy(userId: string): Promise<Pharmacy | null> {
  const { data, error } = await supabase.from('pharmacies').select(PHARMACY_COLUMNS).eq('owner_id', userId).maybeSingle()
  fail(error)
  return data as unknown as Pharmacy | null
}
