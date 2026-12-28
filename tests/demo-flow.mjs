// Drives the whole demo in a real browser. Needs the local stack and Google Chrome.
import './local-env.mjs'
import jsQR from 'jsqr'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import writeXlsx from 'write-excel-file/node'
import { isLocal } from '../scripts/admin.mjs'

assert(isLocal, 'Tests reset data and only run against a local Supabase.')
const seed = () => execFileSync('node', ['scripts/seed.mjs'], { stdio: 'ignore', env: { ...process.env, DEMO_EMAIL: '', DEMO_PASSWORD: '' } })
const BASE = 'http://localhost:5181'
const OUT = 'tests/screenshots'
mkdirSync(OUT, { recursive: true })
seed()

const server = spawn('node_modules/.bin/vite', ['--port', '5181', '--bypass-lock'], { stdio: 'ignore' })
for (let i = 0; i < 60; i++) {
  if (await fetch(BASE).then((r) => r.ok, () => false)) break
  await new Promise((r) => setTimeout(r, 500))
}

const browser = await chromium.launch({ channel: 'chrome' })
const problems = []
const open = async (viewport) => {
  const context = await browser.newContext({ viewport, acceptDownloads: true })
  const page = await context.newPage()
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => m.type() === 'error' && problems.push(`${m.text()} ${m.location().url}`))
  page.setDefaultTimeout(10_000)
  return page
}
const step = (s) => console.log(`  ok ${s}`)
const noSideScroll = async (page) =>
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `horizontal scroll on ${page.url()}`)
const rows = (page) => page.locator('#stock tbody tr')

try {
  const phone = await open({ width: 390, height: 844 })
  const desk = await open({ width: 1280, height: 900 })

  await phone.goto(`${BASE}/sharma`)
  for (const text of ['DEMO DATA.', 'DEMO-20-12345', 'DEMO-UPPC-12345', 'Amit Sharma', 'Rajesh Kumar', 'Last stock updated'])
    await phone.getByText(text).first().waitFor()
  assert(await phone.locator('img[alt^="Photograph of"]').evaluate((i) => i.decode().then(() => i.naturalWidth > 0)))
  assert.equal(await phone.getByRole('link', { name: /sign in|dashboard/i }).count(), 0)
  assert.equal(await phone.getByText('PTR').count(), 0)
  await noSideScroll(phone)
  await phone.screenshot({ path: `${OUT}/public-mobile.png`, fullPage: true })
  step('public page shows licence, pharmacist, photo and no admin controls')

  assert.equal(await rows(phone).count(), 8)
  await phone.getByRole('button', { name: 'Next' }).click()
  assert.equal(await rows(phone).count(), 2)
  const search = phone.getByRole('searchbox')
  await search.fill('testacet')
  assert.equal(await rows(phone).count(), 1)
  await search.fill('no-such-medicine')
  await phone.getByText('No medicines match your search').waitFor()
  await search.fill('')
  await phone.getByLabel('Filter by availability').selectOption('out')
  assert.equal(await rows(phone).count(), 3)
  await phone.getByLabel('Filter by availability').selectOption('all')
  await phone.getByRole('button', { name: 'Antibiotic' }).click()
  assert.equal(await rows(phone).count(), 2)
  step('search, availability filter, category filter and pagination work')

  await desk.goto(`${BASE}/admin`)
  await desk.getByRole('button', { name: 'Sign in' }).click()
  await desk.getByText('Enter a valid email address.').waitFor()
  await desk.getByLabel('Email').fill('owner@sharma-demo.example')
  await desk.getByLabel('Password').fill('wrong-password')
  await desk.getByRole('button', { name: 'Sign in' }).click()
  await desk.getByText('Email or password is incorrect.').waitFor()
  problems.length = 0 // the failed sign-in logs an expected 400
  await desk.getByLabel('Password').fill('Demo@12345')
  await desk.getByRole('button', { name: 'Sign in' }).click()
  await desk.getByText('Profile completion: 100%').waitFor()
  await desk.screenshot({ path: `${OUT}/admin-overview.png`, fullPage: true })
  step('owner signs in and sees the overview')

  await desk.getByRole('link', { name: 'QR code' }).click()
  const [download] = await Promise.all([desk.waitForEvent('download'), desk.getByRole('link', { name: 'Download PNG' }).click()])
  const png = PNG.sync.read(readFileSync(await download.path()))
  const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)
  assert.equal(decoded?.data, `${BASE}/sharma`)
  await desk.screenshot({ path: `${OUT}/admin-qr.png`, fullPage: true })
  await desk.emulateMedia({ media: 'print' })
  await desk.pdf({ path: `${OUT}/poster.pdf`, preferCSSPageSize: true })
  await desk.screenshot({ path: `${OUT}/poster-print.png` })
  await desk.emulateMedia({ media: 'screen' })
  const scanned = await open({ width: 390, height: 844 })
  await scanned.goto(decoded.data)
  await scanned.getByRole('heading', { name: 'Sharma Medical Store' }).waitFor()
  await scanned.goto(`${BASE}/pharmacy/sharma-medical-store`)
  await scanned.waitForURL(`${BASE}/sharma`)
  await scanned.getByRole('heading', { name: 'Sharma Medical Store' }).waitFor()
  step('downloaded QR decodes to the pharmacy page, and the old long link redirects')

  await desk.getByRole('link', { name: 'Medicines' }).click()
  await desk.getByRole('button', { name: 'Add medicine' }).click()
  await desk.getByRole('button', { name: 'Save medicine' }).click()
  await desk.getByText('Brand name is required.').waitFor()
  const dialog = desk.getByRole('dialog')
  for (const [label, value] of [['Medicine name', 'Aaademo 5 mg'], ['Brand name', 'Aaademo'], ['Generic name', 'Sample generic'], ['Manufacturer', 'Example Pharma'], ['Category', 'Allergy']])
    await dialog.getByLabel(label).fill(value)
  await dialog.getByRole('button', { name: 'Save medicine' }).click()
  await desk.getByText('Aaademo 5 mg added.').waitFor()
  step('owner adds a medicine')

  await desk.getByRole('searchbox').fill('testacet')
  await desk.getByRole('switch', { name: 'Testacet 500 mg Tablet available' }).click()
  await desk.locator('[role="switch"][aria-label^="Testacet"][aria-checked="false"]').waitFor()
  await desk.getByRole('searchbox').fill('')
  await desk.getByRole('button', { name: 'Edit Aaademo 5 mg' }).click()
  await dialog.getByLabel('Brand name').fill('Aaademo Plus')
  await dialog.getByRole('button', { name: 'Save medicine' }).click()
  await desk.getByText('Aaademo 5 mg updated.').waitFor()
  await desk.screenshot({ path: `${OUT}/admin-medicines.png`, fullPage: true })
  step('owner changes availability and edits a medicine')

  await desk.getByRole('link', { name: 'Profile', exact: true }).click()
  await desk.getByLabel('Pharmacist name').fill('Sunita Demo')
  await desk.getByLabel('Contact number').fill('abc')
  await desk.getByRole('button', { name: 'Save profile' }).click()
  await desk.getByText('Enter a phone number').waitFor()
  await desk.getByLabel('Contact number').fill('+91 11111 11111')
  await desk.getByRole('button', { name: 'Add a field' }).click()
  await desk.getByLabel('Extra field 1 label').fill('GSTIN')
  await desk.getByLabel('Extra field 1 value').fill('DEMO-GSTIN')
  await desk.getByLabel('Pharmacist photograph').setInputFiles(`${OUT}/admin-qr.png`)
  await desk.getByRole('button', { name: 'Save profile' }).click()
  await desk.getByText('Profile saved.').waitFor()
  step('owner updates pharmacist, contact, extra field and photo')

  await phone.reload()
  await phone.getByText('Sunita Demo').waitFor()
  await phone.getByText('DEMO-GSTIN').waitFor()
  await phone.getByText('Call +91 11111 11111').waitFor()
  assert((await phone.locator('img[alt^="Photograph of"]').getAttribute('src')).includes('.jpg'))
  await phone.getByRole('searchbox').fill('aaademo plus')
  await phone.getByText('Aaademo 5 mg').waitFor()
  await phone.getByRole('searchbox').fill('testacet')
  await rows(phone).getByText('Out of Stock').waitFor()
  step('changes are visible on the public page')

  const header = ['Medicine Name', 'Brand Name', 'Generic Name', 'Manufacturer', 'Category', 'Availability']
  await desk.getByRole('link', { name: 'Bulk upload' }).click()
  await desk.getByRole('heading', { name: 'Bulk stock upload' }).waitFor()
  const file = desk.locator('input[type=file]')
  writeFileSync(`${OUT}/bad.csv`, `${header.join(',')}\nBulk A,,x,Maker,Test,Maybe\n`)
  await file.setInputFiles(`${OUT}/bad.csv`)
  await desk.getByText('Brand name is required.').waitFor()
  assert(await desk.getByRole('button', { name: 'Import 1 rows' }).isDisabled())
  writeFileSync(`${OUT}/good.csv`, `﻿${header.join(',')}\n"Bulk A, 10 mg",BulkA,x,Maker,Test,Available\nTestacet 500 mg Tablet,Testacet,Paracetamol (sample),Example Pharma,Pain relief,Available\n`)
  await file.setInputFiles(`${OUT}/good.csv`)
  await desk.getByText('2 rows: 1 new, 1 updates, 0 unchanged, 0 with errors.').waitFor()
  await desk.getByRole('button', { name: 'Import 2 rows' }).click()
  await desk.getByText('1 added, 1 updated, 0 unchanged').waitFor()
  await writeXlsx([header, ['Excel Demo', 'Xl', 'x', 'Maker', 'Test', 'Out of Stock']].map((r) => r.map((value) => ({ value })))).toFile(`${OUT}/stock.xlsx`)
  await file.setInputFiles(`${OUT}/stock.xlsx`)
  await desk.getByRole('button', { name: 'Import 1 rows' }).click()
  await desk.getByText('1 added, 0 updated').waitFor()
  step('CSV and Excel uploads preview, validate and import')

  await desk.getByRole('link', { name: 'Medicines' }).click()
  await desk.getByRole('searchbox').fill('Excel Demo')
  await desk.getByRole('button', { name: 'Delete Excel Demo' }).click()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await desk.getByRole('button', { name: 'Delete Excel Demo' }).click()
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await desk.getByText('Excel Demo deleted.').waitFor()
  await desk.getByRole('link', { name: 'Overview' }).click()
  await desk.getByRole('cell', { name: 'Deleted' }).waitFor()
  await desk.getByRole('button', { name: 'Confirm stock is current' }).click()
  await dialog.getByRole('button', { name: 'Yes, stock is current' }).click()
  await desk.getByText('Stock date updated.').waitFor()
  step('delete needs confirmation and history is recorded')

  await desk.getByRole('link', { name: 'Profile', exact: true }).click()
  await desk.getByLabel('Hospital pharmacy mode').check()
  await desk.getByRole('button', { name: 'Save profile' }).click()
  await desk.getByText('Profile saved.').waitFor()
  await phone.reload()
  await phone.getByRole('searchbox').fill('testacet')
  await phone.getByText('₹16.50').waitFor()
  await noSideScroll(phone)
  await desk.getByRole('link', { name: 'Medicines' }).click()
  await desk.getByRole('searchbox').fill('demofen')
  await desk.getByRole('button', { name: 'Edit Demofen 400 mg Tablet' }).click()
  await dialog.getByLabel(/PTC/).fill('25.75')
  await dialog.getByRole('button', { name: 'Save medicine' }).click()
  await desk.getByText('₹25.75').waitFor()
  await desk.goto(`${BASE}/sharma`)
  await desk.getByText('Patient Price (PTC)').first().waitFor()
  await desk.screenshot({ path: `${OUT}/public-desktop-hospital.png`, fullPage: true })
  step('hospital mode shows and edits PTR and PTC')

  await desk.setViewportSize({ width: 390, height: 844 })
  for (const path of ['/admin', '/admin/profile', '/admin/medicines', '/admin/import', '/admin/qr']) {
    await desk.goto(BASE + path)
    await desk.getByRole('navigation', { name: 'Dashboard' }).waitFor()
    await desk.waitForLoadState('networkidle')
    await noSideScroll(desk)
  }
  await desk.screenshot({ path: `${OUT}/admin-mobile.png`, fullPage: true })
  await desk.getByRole('button', { name: 'Sign out' }).click()
  await desk.getByRole('heading', { name: 'Owner sign in' }).waitFor()
  await desk.getByRole('button', { name: 'Try the owner demo' }).click()
  await desk.getByRole('navigation', { name: 'Dashboard' }).waitFor()
  await phone.goto(`${BASE}/nope`)
  await phone.getByText('Pharmacy not found').waitFor()
  step('dashboard fits a phone, sign out works, unknown URL handled')

  assert.deepEqual(problems, [])
  console.log('demo flow passed')
} finally {
  await browser.close()
  server.kill()
  seed()
}
