// Row level security and write rules, checked against the local Supabase stack.
import './local-env.mjs'
import { createClient } from '@supabase/supabase-js'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import ws from 'ws'
import { admin, isLocal, must } from '../scripts/admin.mjs'

assert(isLocal, 'Tests reset data and only run against a local Supabase.')
const seed = () => execFileSync('node', ['scripts/seed.mjs'], { stdio: 'ignore', env: { ...process.env, DEMO_EMAIL: '', DEMO_PASSWORD: '' } })
seed()

const client = () =>
  createClient(process.env.SUPABASE_URL, process.env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false }, realtime: { transport: ws } })
const signIn = async (email, password) => {
  const c = client()
  must(await c.auth.signInWithPassword({ email, password }))
  return c
}
let passed = 0
const test = async (name, fn) => {
  await fn()
  passed++
  console.log(`  ok ${name}`)
}

const otherEmail = `other-${Date.now()}@test.example`
execFileSync('node', ['scripts/create-owner.mjs', otherEmail, 'Isolation Test Pharmacy'], {
  stdio: 'ignore',
  env: { ...process.env, OWNER_PASSWORD: 'Other@12345' },
})

const anon = client()
const owner = await signIn('owner@sharma-demo.example', 'Demo@12345')
const other = await signIn(otherEmail, 'Other@12345')
const demo = must(await anon.from('pharmacies').select('id,name,pharmacist_photo_path').eq('slug', 'sharma').single())
const mine = async () => must(await admin.from('medicines').select('*').eq('pharmacy_id', demo.id).order('name'))
const first = (await mine())[0]
const item = { name: 'Zed 1 mg', brand: 'Zed', generic_name: 'Sample', manufacturer: 'Example', category: 'Test', available: true }

try {
  await test('anyone can read the published pharmacy and its 10 medicines', async () => {
    assert.equal(demo.name, 'Sharma Medical Store')
    assert.equal(must(await anon.from('medicines').select('id').eq('pharmacy_id', demo.id)).length, 10)
  })
  await test('visitors cannot read owner ids or stock history', async () => {
    assert((await anon.from('pharmacies').select('owner_id')).error)
    assert((await anon.from('stock_updates').select('*')).error)
  })
  await test('visitors cannot write anything', async () => {
    assert((await anon.from('pharmacies').update({ name: 'Hacked' }).eq('id', demo.id)).error)
    assert((await anon.from('medicines').update({ available: false }).eq('id', first.id)).error)
    assert((await anon.from('medicines').delete().eq('id', first.id)).error)
    assert((await anon.rpc('save_medicines', { items: [item], src: 'add' })).error)
    assert((await anon.rpc('delete_medicine', { medicine: first.id })).error)
    assert((await anon.rpc('confirm_stock')).error)
    assert.equal((await mine()).length, 10)
  })
  await test('public sign-up is disabled', async () => {
    assert((await client().auth.signUp({ email: `x${Date.now()}@test.example`, password: 'Password@123' })).error)
  })
  await test('prices are hidden unless hospital mode is on', async () => {
    assert.equal(must(await anon.from('medicine_prices').select('*')).length, 0)
    assert.equal(must(await other.from('medicine_prices').select('*')).length, 0)
    must(await owner.from('pharmacies').update({ hospital_mode: true }).eq('id', demo.id))
    assert.equal(must(await anon.from('medicine_prices').select('*')).length, 10)
    must(await owner.from('pharmacies').update({ hospital_mode: false }).eq('id', demo.id))
  })
  await test('another owner cannot change this pharmacy or its stock', async () => {
    assert.equal(must(await other.from('pharmacies').update({ name: 'Hacked' }).eq('id', demo.id).select('id')).length, 0)
    assert((await other.rpc('set_availability', { medicine: first.id, is_available: false })).error)
    assert((await other.rpc('delete_medicine', { medicine: first.id })).error)
    assert((await other.rpc('save_medicines', { items: [{ ...item, id: first.id }], src: 'edit' })).error)
    assert.equal(must(await other.from('stock_updates').select('*').eq('pharmacy_id', demo.id)).length, 0)
    assert.deepEqual((await mine())[0], first)
  })
  await test('unpublished pharmacy, stock and prices are private', async () => {
    must(await owner.from('pharmacies').update({ published: false, hospital_mode: true }).eq('id', demo.id))
    for (const c of [anon, other]) {
      assert.equal(must(await c.from('pharmacies').select('id').eq('id', demo.id)).length, 0)
      assert.equal(must(await c.from('medicines').select('id').eq('pharmacy_id', demo.id)).length, 0)
      assert.equal(must(await c.from('medicine_prices').select('medicine_id').eq('pharmacy_id', demo.id)).length, 0)
    }
    assert.equal(must(await owner.from('medicines').select('id')).length, 10)
    must(await owner.from('pharmacies').update({ published: true, hospital_mode: false }).eq('id', demo.id))
  })
  await test('owner cannot forge the stock date, URL, demo flag or ownership', async () => {
    for (const patch of [{ stock_updated_at: new Date().toISOString() }, { slug: 'taken' }, { is_demo: false }, { owner_id: demo.id }])
      assert((await owner.from('pharmacies').update(patch).eq('id', demo.id)).error, JSON.stringify(patch))
    assert((await owner.from('medicines').insert({ ...item, pharmacy_id: demo.id })).error)
    assert((await owner.from('stock_updates').insert({ pharmacy_id: demo.id, source: 'confirm' })).error)
  })
  await test('a bulk upload with one bad row changes nothing', async () => {
    const before = await mine()
    assert((await owner.rpc('save_medicines', { items: [item, { ...item, name: '' }], src: 'bulk' })).error)
    assert.deepEqual(await mine(), before)
  })
  await test('photos: only the owner can write, and only raster images', async () => {
    const png = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' })
    const bucket = (c) => c.storage.from('pharmacist-photos')
    assert((await bucket(anon).upload(`${demo.id}/a.png`, png)).error)
    assert((await bucket(other).upload(`${demo.id}/b.png`, png)).error)
    assert((await bucket(owner).upload(`${demo.id}/c.svg`, new Blob(['<svg/>'], { type: 'image/svg+xml' }))).error)
    await bucket(other).remove([demo.pharmacist_photo_path])
    assert.equal((await fetch(bucket(anon).getPublicUrl(demo.pharmacist_photo_path).data.publicUrl)).status, 200)
  })
  await test('shared demo: edits work, but visitors cannot lock out, upload or unpublish', async () => {
    must(await admin.rpc('set_public_demo', { page: 'sharma', enabled: true }))
    assert((await owner.rpc('set_public_demo', { page: 'sharma', enabled: false })).error)
    assert((await owner.rpc('reset_public_demo')).error)
    assert.equal(must(await owner.rpc('is_public_demo')), true)
    assert((await owner.auth.updateUser({ password: 'Changed@12345' })).error)
    assert((await owner.auth.updateUser({ email: 'thief@test.example' })).error)
    await signIn('owner@sharma-demo.example', 'Demo@12345')
    assert((await owner.storage.from('pharmacist-photos').upload(`${demo.id}/x.png`, new Blob(['x'], { type: 'image/png' }))).error)
    must(await owner.from('pharmacies').update({ published: false, pharmacist_photo_path: null, name: 'Vandal' }).eq('id', demo.id))
    const page = must(await anon.from('pharmacies').select('name,pharmacist_photo_path').eq('id', demo.id).single())
    assert.deepEqual(page, { name: 'Vandal', pharmacist_photo_path: demo.pharmacist_photo_path })
    must(await owner.rpc('delete_medicine', { medicine: first.id }))
    const many = Array.from({ length: 45 }, (_, i) => ({ ...item, name: `Flood ${i}` }))
    assert((await owner.rpc('save_medicines', { items: many, src: 'bulk' })).error)
    must(await owner.rpc('save_medicines', { items: [item], src: 'add' }))
  })
  await test('the hourly restore puts the shared demo back', async () => {
    must(await admin.rpc('reset_public_demo'))
    assert.equal(must(await anon.from('pharmacies').select('name').eq('id', demo.id).single()).name, demo.name)
    const now = await mine()
    assert.equal(now.length, 10)
    assert(now.some((m) => m.id === first.id))
  })
} finally {
  const { users } = must(await admin.auth.admin.listUsers({ perPage: 200 }))
  for (const u of users.filter((u) => u.email === otherEmail)) await admin.auth.admin.deleteUser(u.id)
  seed()
}
console.log(`security: ${passed} checks passed`)
