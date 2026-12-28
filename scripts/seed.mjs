// Creates (or resets) the fictional demo pharmacy.
import { readFileSync } from 'node:fs'
import { admin, findUser, isLocal, must } from './admin.mjs'

const email = process.env.DEMO_EMAIL || 'owner@sharma-demo.example'
const password = process.env.DEMO_PASSWORD || (isLocal ? 'Demo@12345' : '')
if (!password) {
  console.error('Set DEMO_PASSWORD to a strong password before seeding a hosted project.')
  process.exit(1)
}
const slug = 'sharma-medical-store'

let user = await findUser(email)
const existing = must(await admin.from('pharmacies').select('id,owner_id,is_demo').eq('slug', slug).maybeSingle())
if (existing && (!existing.is_demo || existing.owner_id !== user?.id)) {
  console.error(`"${slug}" already exists and is not this demo account's data. Nothing was changed.`)
  process.exit(1)
}
user ??= must(await admin.auth.admin.createUser({ email, password, email_confirm: true })).user

if (existing) {
  const files = must(await admin.storage.from('pharmacist-photos').list(existing.id))
  if (files.length) must(await admin.storage.from('pharmacist-photos').remove(files.map((f) => `${existing.id}/${f.name}`)))
  must(await admin.from('pharmacies').delete().eq('id', existing.id))
}

const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString()
const pharmacy = must(
  await admin
    .from('pharmacies')
    .insert({
      owner_id: user.id,
      slug,
      name: 'Sharma Medical Store',
      licence_holder: 'Amit Sharma',
      address: 'Civil Lines, Prayagraj, Uttar Pradesh',
      phone: '+91 00000 00000',
      opening_hours: 'Mon–Sat: 9:00 AM – 9:00 PM\nSunday: 10:00 AM – 2:00 PM',
      drug_licences: ['DEMO-20-12345'],
      pharmacist_name: 'Rajesh Kumar',
      pharmacist_reg_no: 'DEMO-UPPC-12345',
      published: true,
      is_demo: true,
      stock_updated_at: daysAgo(3),
    })
    .select()
    .single(),
)

const photo = `${pharmacy.id}/pharmacist-demo.png`
must(
  await admin.storage
    .from('pharmacist-photos')
    .upload(photo, readFileSync(new URL('./demo-pharmacist.png', import.meta.url)), { contentType: 'image/png', upsert: true }),
)
must(await admin.from('pharmacies').update({ pharmacist_photo_path: photo }).eq('id', pharmacy.id))

// Every name below is invented. [name, brand, generic, manufacturer, category, available, PTR, PTC]
const stock = [
  ['Demofen 400 mg Tablet', 'Demofen', 'Ibuprofen (sample)', 'Sample Labs Pvt Ltd', 'Pain relief', true, 18, 24],
  ['Testacet 500 mg Tablet', 'Testacet', 'Paracetamol (sample)', 'Example Pharma', 'Pain relief', true, 12, 16.5],
  ['Mockcillin 250 mg Capsule', 'Mockcillin', 'Amoxicillin (sample)', 'Demo Healthcare', 'Antibiotic', false, 46, 58],
  ['Samplezith 500 mg Tablet', 'Samplezith', 'Azithromycin (sample)', 'Sample Labs Pvt Ltd', 'Antibiotic', true, 72, 94],
  ['Fictirizine 10 mg Tablet', 'Fictirizine', 'Cetirizine (sample)', 'Placeholder Remedies', 'Allergy', true, 9, 13],
  ['Demoprazole 20 mg Capsule', 'Demoprazole', 'Omeprazole (sample)', 'Example Pharma', 'Digestive', true, 31, 42],
  ['Testformin 500 mg Tablet', 'Testformin', 'Metformin (sample)', 'Demo Healthcare', 'Diabetes', true, 22, 29],
  ['Mocklodipine 5 mg Tablet', 'Mocklo', 'Amlodipine (sample)', 'Placeholder Remedies', 'Heart and BP', false, 19, 27],
  ['Samplyte ORS Sachet', 'Samplyte', 'Oral rehydration salts (sample)', 'Sample Labs Pvt Ltd', 'Digestive', true, 15, 21],
  ['Demovit D3 Sachet', 'Demovit', 'Cholecalciferol (sample)', 'Example Pharma', 'Vitamins', false, 28, 36],
]
const medicines = must(
  await admin
    .from('medicines')
    .insert(stock.map(([name, brand, generic_name, manufacturer, category, available]) => ({ pharmacy_id: pharmacy.id, name, brand, generic_name, manufacturer, category, available })))
    .select('id,name'),
)
// Prices stay hidden until hospital mode is switched on.
must(
  await admin.from('medicine_prices').insert(
    medicines.map((m) => {
      const [, , , , , , ptr, ptc] = stock.find((s) => s[0] === m.name)
      return { medicine_id: m.id, pharmacy_id: pharmacy.id, ptr, ptc }
    }),
  ),
)
must(
  await admin
    .from('stock_updates')
    .insert({ pharmacy_id: pharmacy.id, source: 'bulk', note: 'Demo data loaded', added: medicines.length, created_at: daysAgo(3) }),
)

console.log(`Demo pharmacy ready at /pharmacy/${slug}`)
console.log(`Owner: ${email}${isLocal ? ` / ${password}` : ''}`)
