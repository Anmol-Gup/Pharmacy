// Writes .env.local for the running local Supabase stack.
import { existsSync, writeFileSync } from 'node:fs'
import { localEnv } from './local-status.mjs'

if (existsSync('.env.local') && !process.argv.includes('--force')) {
  console.log('.env.local already exists; left unchanged (use --force to overwrite).')
  process.exit(0)
}
writeFileSync('.env.local', Object.entries(localEnv()).map(([k, v]) => `${k}=${v}\n`).join(''))
console.log('Wrote .env.local')
