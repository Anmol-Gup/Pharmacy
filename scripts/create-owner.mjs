// Onboards another pharmacy. Usage:
//   OWNER_PASSWORD=... node scripts/create-owner.mjs <email> "<pharmacy name>"
import { admin, findUser, must } from './admin.mjs'

const [email, name] = process.argv.slice(2)
const password = process.env.OWNER_PASSWORD
if (!email || !name || !password || password.length < 8) {
  console.error('Usage: OWNER_PASSWORD=<8+ chars> node scripts/create-owner.mjs <email> "<pharmacy name>"')
  process.exit(1)
}
if (await findUser(email)) {
  console.error('That email already has an account.')
  process.exit(1)
}

const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'pharmacy'
let slug = base
// Page addresses the app itself uses.
const reserved = ['admin', 'demo', 'pharmacy', 'supabase', 'assets']
for (let i = 2; reserved.includes(slug) || must(await admin.from('pharmacies').select('id').eq('slug', slug).maybeSingle()); i++) slug = `${base}-${i}`

const { user } = must(await admin.auth.admin.createUser({ email, password, email_confirm: true }))
const { error } = await admin.from('pharmacies').insert({
  owner_id: user.id,
  slug,
  name,
  licence_holder: 'To be updated',
  address: 'To be updated',
  phone: '0000000000',
  opening_hours: 'To be updated',
  drug_licences: ['To be updated'],
})
if (error) {
  await admin.auth.admin.deleteUser(user.id)
  throw new Error(error.message)
}
console.log(`Created /${slug} (unpublished until the owner publishes it).`)
