export type Errors = Record<string, string>

const between = (v: string, min: number, max: number) => v.trim().length >= min && v.trim().length <= max

export type MedicineInput = {
  name: string
  brand: string
  generic_name: string
  manufacturer: string
  category: string
  available: boolean
  ptr: string
  ptc: string
}

export const MEDICINE_FIELDS = [
  ['name', 'Medicine name', 120],
  ['brand', 'Brand name', 120],
  ['generic_name', 'Generic name', 200],
  ['manufacturer', 'Manufacturer', 120],
  ['category', 'Category', 60],
] as const

const PRICE = /^\d{1,7}(\.\d{1,2})?$/

export function checkMedicine(m: MedicineInput, priceRequired: boolean): Errors {
  const errors: Errors = {}
  for (const [key, label, max] of MEDICINE_FIELDS) {
    if (!m[key].trim()) errors[key] = `${label} is required.`
    else if (m[key].trim().length > max) errors[key] = `${label} must be ${max} characters or fewer.`
  }
  const ptr = m.ptr.trim()
  const ptc = m.ptc.trim()
  for (const [key, label, value, other] of [['ptr', 'PTR', ptr, ptc], ['ptc', 'PTC', ptc, ptr]] as const) {
    if (!value) {
      if (priceRequired || other) errors[key] = `${label} is required.`
    } else if (!PRICE.test(value)) errors[key] = `${label} must be a number such as 45 or 45.50.`
  }
  return errors
}

export type ProfileInput = {
  name: string
  licence_holder: string
  address: string
  phone: string
  opening_hours: string
  drug_licences: string[]
  pharmacist_name: string
  pharmacist_reg_no: string
  extra_fields: { label: string; value: string }[]
}

export function checkProfile(p: ProfileInput): Errors {
  const errors: Errors = {}
  if (!between(p.name, 2, 120)) errors.name = 'Enter the pharmacy or firm name (2–120 characters).'
  if (!between(p.licence_holder, 2, 120)) errors.licence_holder = 'Enter the licence holder name.'
  if (!between(p.address, 5, 300)) errors.address = 'Enter the licensed premises address (5–300 characters).'
  if (!/^\+?[0-9][0-9 -]{6,18}$/.test(p.phone.trim())) errors.phone = 'Enter a phone number using digits, spaces or dashes.'
  if (!between(p.opening_hours, 2, 200)) errors.opening_hours = 'Enter the opening hours.'
  const licences = p.drug_licences.map((l) => l.trim()).filter(Boolean)
  if (!licences.length) errors.drug_licences = 'Add at least one drug licence number.'
  else if (licences.length > 10 || licences.some((l) => l.length > 60))
    errors.drug_licences = 'Use up to 10 licence numbers of 60 characters each.'
  if (p.pharmacist_name.trim().length > 120) errors.pharmacist_name = 'Use 120 characters or fewer.'
  if (p.pharmacist_reg_no.trim().length > 60) errors.pharmacist_reg_no = 'Use 60 characters or fewer.'
  const extras = p.extra_fields.filter((f) => f.label.trim() || f.value.trim())
  if (extras.some((f) => !between(f.label, 1, 60) || !between(f.value, 1, 300)))
    errors.extra_fields = 'Each extra field needs a label (up to 60) and a value (up to 300 characters).'
  return errors
}

export function completion(p: ProfileInput & { pharmacist_photo_path: string | null }) {
  const items: [string, boolean][] = [
    ['Pharmacy name', !!p.name],
    ['Drug licence number', p.drug_licences.length > 0],
    ['Licence holder', !!p.licence_holder],
    ['Premises address', !!p.address],
    ['Contact number', !!p.phone],
    ['Opening hours', !!p.opening_hours],
    ['Pharmacist name', !!p.pharmacist_name],
    ['Registration number', !!p.pharmacist_reg_no],
    ['Pharmacist photograph', !!p.pharmacist_photo_path],
  ]
  const missing = items.filter(([, ok]) => !ok).map(([label]) => label)
  return { percent: Math.round(((items.length - missing.length) / items.length) * 100), missing }
}
