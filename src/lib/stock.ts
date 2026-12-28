import { fail } from './data'
import { toPayload } from './import'
import { supabase } from './supabase'

export type MedicinePayload = ReturnType<typeof toPayload>

/** The medicine changes the dashboard can make. The private demo supplies its own version. */
export type StockActions = {
  save: (item: MedicinePayload & { id?: string }, src: 'add' | 'edit') => Promise<void>
  setAvailability: (id: string, available: boolean) => Promise<void>
  remove: (id: string) => Promise<void>
}

export const databaseStock: StockActions = {
  save: async (item, src) => fail((await supabase.rpc('save_medicines', { items: [item], src })).error),
  setAvailability: async (id, available) => fail((await supabase.rpc('set_availability', { medicine: id, is_available: available })).error),
  remove: async (id) => fail((await supabase.rpc('delete_medicine', { medicine: id })).error),
}
