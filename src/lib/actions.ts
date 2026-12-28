// Every change the dashboard can make. The real dashboard writes to Supabase; /demo swaps in a browser-only version.
import { fail, type Pharmacy } from './data'
import { toPayload } from './import'
import { PHOTO_BUCKET, supabase } from './supabase'

export type MedicinePayload = ReturnType<typeof toPayload>
export type ImportResult = { added: number; updated: number; unchanged: number }
export type ProfilePatch = Pick<
  Pharmacy,
  | 'name' | 'licence_holder' | 'address' | 'phone' | 'opening_hours' | 'drug_licences'
  | 'pharmacist_name' | 'pharmacist_reg_no' | 'extra_fields' | 'hospital_mode' | 'published'
>
export type PhotoChange = { blob: Blob | null; remove: boolean }

export type Actions = {
  save: (item: MedicinePayload & { id?: string }, src: 'add' | 'edit') => Promise<void>
  setAvailability: (id: string, available: boolean) => Promise<void>
  remove: (id: string) => Promise<void>
  confirmStock: () => Promise<void>
  importRows: (items: MedicinePayload[]) => Promise<ImportResult>
  saveProfile: (patch: ProfilePatch, photo: PhotoChange) => Promise<void>
}

export const databaseActions = (pharmacy: Pharmacy): Actions => ({
  save: async (item, src) => fail((await supabase.rpc('save_medicines', { items: [item], src })).error),
  setAvailability: async (id, available) => fail((await supabase.rpc('set_availability', { medicine: id, is_available: available })).error),
  remove: async (id) => fail((await supabase.rpc('delete_medicine', { medicine: id })).error),
  confirmStock: async () => fail((await supabase.rpc('confirm_stock')).error),
  async importRows(items) {
    const { data, error } = await supabase.rpc('save_medicines', { items, src: 'bulk' })
    fail(error)
    return data as ImportResult
  },
  async saveProfile(patch, photo) {
    const bucket = supabase.storage.from(PHOTO_BUCKET)
    const old = pharmacy.pharmacist_photo_path
    let uploaded: string | null = null
    let path = photo.remove ? null : old
    try {
      if (photo.blob) {
        uploaded = `${pharmacy.id}/pharmacist-${Date.now()}.jpg`
        fail((await bucket.upload(uploaded, photo.blob, { contentType: 'image/jpeg' })).error)
        path = uploaded
      }
      const { data, error } = await supabase
        .from('pharmacies')
        .update({ ...patch, pharmacist_photo_path: path })
        .eq('id', pharmacy.id)
        .select('id')
      fail(error)
      if (!data?.length) throw new Error('Your changes were not saved. Sign in again and retry.')
    } catch (e) {
      if (uploaded) await bucket.remove([uploaded])
      throw e
    }
    if (old && old !== path) await bucket.remove([old])
  },
})
